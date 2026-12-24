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
  BREEZE = 3,
  TERRAZZO = 16,
  STRAW = 16,
  RUBBLE = 17,
  ALL = 18
const ROOM = 18,
  STEEL = 19,
  ENAMEL = 20,
  GLASS = 21,
  TUBE = 22,
  METRES = [2.4, 2.56, 1.8, 1.6, 3, 3, 1.6, 0.64, 3.2, 1.6, 1.2, 1, 1, 1, 1, 1, 1.6, 2.4, 1, 1, 1, 1, 1]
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
  const old = (i) => 0.5 + D[i] * 0.018 + F[i] * 0.006
  yield* layer(
    PLAIN,
    (x, y, i) => F[i] * 0.05 + D[i] * 0.2,
    (x, y, i) => {
      grey(old(i))
      return 0.5 + D[i] * 0.12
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
  // how far inside a hole a point lies, in halves of a block: between frame and ring in the corners, between ring and cross in the middle
  const hole = (x, y) => {
    const u = abs((x % 128) / 64 - 1),
      v = abs((y % 128) / 64 - 1),
      r = hypot(u, v)
    return max(min(r - 0.86, 0.93 - max(u, v)), min(0.72 - r, min(u, v) - 0.085))
  }
  yield* layer(
    SHINGLE,
    (x, y, i) => smooth(-0.03, 0.05, -hole(x, y)) * 22,
    (x, y, i) => {
      grey(0.5 + D[i] * 0.02)
      const h = smooth(-0.02, 0.03, hole(x, y))
      if (h) {
        stain(0.11, 0.13, 0.14, h)
        bare(h)
      }
      return 0.4
    },
    0.9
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
    (x, y, i) => F[i] * 1.2 + noise(x, y, 64) * 0.8,
    (x, y, i) => {
      grey(0.5 + D[i] * 0.03 + F[i] * 0.025)
      return 0.45
    }
  )
  yield
  yield* layer(
    PLANK,
    (x, y, i) => {
      const e = edge(x, 64),
        g = noise(x, y, 128, 5)
      return min(e, 2.5) * 1.6 + g * 0.4
    },
    (x, y, i) => {
      const p = x >> 6,
        e = edge(x, 64),
        g = noise(x, y, 170, 4) * 0.6 + noise(x + p * 37, y, 90, 9) * 0.4,
        w = noise(x + p * 91, y + p * 57, 17, 3),
        t = 0.5 + g * 0.085 + w * 0.05 + grain[p * 31 + 400] * 0.075 + D[i] * 0.02
      grey(t * 1.01, t, t * 0.985)
      if (e < 2) stain(0.1, 0.08, 0.07, 0.8 * (1 - e / 3))
      return 0.5 + g * 0.12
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
    (x, y, i) => min(edge(x, 128), edge(y, 128), 2) * 1.2 + F[i] * 0.4,
    (x, y, i) => {
      const d = min(edge(x, 128), edge(y, 128)),
        id = grain[(x >> 7) + (y >> 7) * 4 + 600],
        t = 0.5 + id * 0.022 + D[i] * 0.03 + F[i] * 0.02
      grey(t, t, t * 0.99)
      stain(0.33, 0.31, 0.28, smooth(2, 0.8, d) * 0.6)
      return 0.5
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
  {
    const n = 52,
      C = [
        [0.3, 0.36, 0.36],
        [0.44, 0.31, 0.22],
        [0.66, 0.64, 0.6],
        [0.58, 0.47, 0.3],
        [0.25, 0.24, 0.24],
      ],
      at = (i, j, k) => grain[(((i + n) % n) * 131 + ((j + n) % n) * 977 + k * 53 + 19) & 65535] * 0.5 + 0.5
    yield* layer(
      TERRAZZO,
      (x, y, i) => min(edge(x, 512), edge(y, 512), 2) * 0.6,
      (x, y, i) => {
        grey(0.52 + D[i] * 0.02)
        const u = (x / N) * n,
          v = (y / N) * n,
          a = floor(u),
          b = floor(v)
        for (let q = -1; q < 2; q++)
          for (let p = -1; p < 2; p++) {
            const X = a + p,
              Y = b + q,
              r = 0.16 + at(X, Y, 2) * 0.42,
              f = at(X, Y, 3) * PI,
              dx = X + at(X, Y, 0) - u,
              dy = Y + at(X, Y, 1) - v,
              c = cos(f),
              s = sin(f),
              d = abs(dx * c + dy * s) / r + abs(-dx * s + dy * c) / (r * 0.62)
            if (d < 1) {
              const k = C[floor(at(X, Y, 4) * 4.99)]
              stain(k[0], k[1], k[2], smooth(1, 0.82, d) * 0.85)
            }
          }
        const e = min(edge(x, 512), edge(y, 512))
        if (e < 2.2) {
          stain(0.62, 0.49, 0.26, 1)
          bare(1)
        }
        return e < 2.2 ? 0.9 : 0.78
      }
    )
  }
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
          else if (wall > 0.62) put(0.5 + 0.36 * wall, 0.49 + 0.35 * wall, 0.43 + 0.33 * wall)
          else put(0.09, 0.15, 0.05)
          if (e > ridge * 0.62) n ? put(0.01, 0.011, 0.016) : put(0.3, 0.29, 0.26)
          if (n && roof[(i * 5 + 2) & 127] > 0.35 && abs(q - 0.5) < 0.16 && e > 0.018 && e < 0.05)
            put(1, 0.66, 0.3)
        } else {
          const w = up < 0.25 ? 0 : up < 0.8 ? 1 : up < 1.32 ? 2 : 3,
            haze = smooth(0, 0.25, e) // land near the horizon, window, land overhead, window
          if (!n) {
            if (w === 1 || w === 3) {
              const bar = abs(((((a * 14) % 1) + 1) % 1) - 0.5) < 0.035 ? 0.6 : 1
              put(0.7 * bar, 0.88 * bar, 1.1 * bar)
            } else if (w === 2) put(0.46, 0.57, 0.6)
            else put(mix(0.92, 0.5, haze), mix(0.97, 0.66, haze), mix(1.0, 0.8, haze))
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
  if(hour>.998)return 1.;                                        // a lamp that is on by day too, in a garage or a kitchen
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
  vec3 c=vPaint,glow=vec3(0.);float gloss=vKind.z,metal=0.,coat=0.,open=vOpen*vOpen,on=lit(vHour,night_,K==${TUBE}?1.:0.);if(K==${LEAF}||K==${HEDGE}||K==${STEEL}||K==${ENAMEL})glow=vInk*on;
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
                                      // big walls: loads of brick from different days
  // Weather: rain streaks on walls, dust and splashed earth near the ground, everything a little bleached from above
  if((K<${SIGN}||K==${RUBBLE})&&metal<.5){
    float run=texture(skin,vec3(dot(vModel.xz,vec2(U.x,U.z))*.23+vSeed,vModel.y*.05,0.)).g*2.;
    c*=mix(1.,.93+.07*smoothstep(.80,1.05,run),level?0.:.6);
    float foot=smoothstep(.75,.0,vModel.y)*(level?0.:1.)*smoothstep(-.2,.2,vModel.y+.3);
    
  }
  if(wet>0.&&K<${ROOM}&&K!=${LEAF}){float up_=smoothstep(.3,.9,N0.y);c*=1.-wet*mix(.15,.35,up_);gloss=mix(gloss,max(gloss,mix(.30,.80,up_)),wet);}
  // Sun. Below an eave the edge of the shade is worked out, not baked: it creeps down the wall as the sun sinks
  float n=dot(N,sun),shade=1.;
  if(vUv.z>.01&&K<${ROOM}){
    vec2 h=normalize(N0.xz+1e-5);float drop=vUv.z*sun.y/max(dot(sun.xz,h),.03),w=.02+fwidth(vUv.w);
    shade=smoothstep(drop-w,drop+w,vUv.w);
  }
  if(shade>.0&&(n>0.||K==${LEAF}||K==${HEDGE}))shade*=townSun(vFlat+N0*.12);
  vec3 own_=vOwn*lit(vOwnHour,night_,0.)*1.6+townBeams(vFlat,N);
  vec3 light=key_*max(0.,n)*shade+mix(ground_,sky_,N.y*.5+.5)*open+key_*vec3(.080,.068,.046)*(.75-.25*N.y)*sqrt(vOpen)*(1.-vOpen)+own_;   // the last part: sun thrown back up under porches and eaves
  if(K==${LEAF}||K==${HEDGE}){                      // leaves let light through
    light=key_*(max(0.,n*.75+.25)*.8+pow(max(0.,-dot(V,sun)),4.)*.35)*shade*mix(.35,1.,open)+mix(ground_,sky_,N.y*.5+.5)*open*open*1.1+own_;
  }
  vec3 o=c*light;
  // Strong colours in full sun stay colours: only lamps, neon and chrome may bloom
  {float hi=max(o.r,max(o.g,o.b)),lo=min(o.r,min(o.g,o.b)),top=mix(1.12,.74,smoothstep(.22,.55,(hi-lo)/max(hi,.001))),a=top*.42;if(hi>a)o*=(a+(top-a)*(1.-exp(-(hi-a)/(top-a))))/hi;}
  vec3 R=reflect(-V,N);float face=max(0.,dot(N,V)),rim=pow(1.-face,5.),blur=max((1.-gloss)*7.,log2(max(length(fwidth(R))*90.,.5)));
  float glint=pow(max(0.,dot(R,sun)),mix(12.,420.,gloss*gloss))*shade*step(0.,n);
  if(K==${ROOM}){
    // Behind the pane is a room: floor, ceiling, walls, something at the back, a lamp. The eye looks in through the glass.
    vec3 d=vec3(-dot(V,U),-V.y,dot(V,N0));                  // right, up, into the room
    bool wide=vKind.w>.5&&vKind.w<3.5,bar_=vKind.w>.5&&vKind.w<1.5;float id=vKind.z*255.,h=hash(id*3.7+floor(vSeed*997.)),g=hash(h*57.+id),card=mod(id,8.);
    float W=wide?60.:2.3,H=vKind.w>2.5&&wide?4.5:wide?3.1:2.5,D=bar_?2.6:wide?5.2:3.7+g*.8;vec3 p=vec3(vUv.xy,0.);
    vec3 t=vec3((sign(d.x)*W-p.x)/(abs(d.x)<1e-4?1e-4:d.x),(d.y>0.?H-p.y:-p.y)/(abs(d.y)<1e-4?1e-4:d.y),D/max(d.z,.02));
    float s=min(t.x,min(t.y,t.z));vec3 q=p+d*s,wall=h<.25?vec3(.62,.55,.40):h<.5?vec3(.46,.54,.46):h<.75?vec3(.60,.47,.36):vec3(.50,.55,.58);
    if(wide)wall=bar_?vec3(.80,.76,.66):vec3(.90,.80,.64);
    vec3 in_=s==t.y?(d.y>0.?vec3(.60,.53,.42):wide?vec3(.55,.49,.39):vec3(.30,.19,.12)):wall*(s==t.z?1.:.86);
    if(s!=t.y){if(wide&&!bar_){float n_=floor(q.x/2.2),k_=hash(n_*7.3+id);in_=mix(in_,k_<.14?vec3(.20,.46,.44):k_<.26?vec3(.66,.33,.14):k_<.40?vec3(.46,.29,.18):in_,.85);in_*=.90+.10*smoothstep(.0,.03,abs(fract(q.x/2.2)-.5)*2.-.0);}else in_*=.93+.07*step(.5,fract((s==t.z?q.x:q.z)*3.2));}
    // What stands at the back
    float z=(D-.35)/max(d.z,.02);vec2 f=(p+d*z).xy;vec4 thing=vec4(0.);bool tv=!wide&&card>2.5&&card<3.5&&h>.3;
    if(bar_)f.x=mod(f.x+2.2,4.4)-2.2;
    if(wide&&!bar_){
      float zf=(D-1.5)/max(d.z,.02);vec2 a=(p+d*zf).xy;float n_=floor(a.x/7.6),k_=hash(n_*3.1+id*.7),px_=fwidth(vUv.x)*1.5+.004;a.x=(a.x-n_*7.6-3.8)*(k_>.5?1.:-1.);
      if(zf<s+.4){
        vec3 so=k_<.34?vec3(.80,.47,.24):k_<.67?vec3(.34,.62,.60):vec3(.86,.68,.32);
        vec2 b=vec2(abs(a.x+1.5),a.y);
        if(b.x<1.25&&b.y>.18&&b.y<(b.x>1.08?.62:.86))thing=vec4(so*(b.y<.46?.80:b.y<.50?.62:1.),.6);else if(abs(b.x-1.0)<.03&&b.y<=.18&&b.y>0.)thing=vec4(.36,.25,.17,.6);
        b=vec2(abs(a.x-.35),a.y);if(b.y>1.36&&b.y<1.78&&b.x<.33-(b.y-1.36)*.42)thing=vec4(1.,.87,.62,1.);else if(b.x<.018+px_&&b.y<1.36&&b.y>0.||b.x<.19&&b.y>0.&&b.y<.04)thing=vec4(.42,.36,.28,.6);
        b=vec2(abs(a.x-1.95),a.y);if(b.x<.56&&b.y>.50&&b.y<1.24)thing=max(b.x-.42,abs(b.y-.88)-.27)<0.?vec4(vec3(.50,.66,.74)*(.72+.28*step(.5,fract(b.y*2.6+k_))),.6):vec4(.62,.40,.25,.6);else if(abs(b.x-.42-(.5-b.y)*.16)<.03&&b.y<=.50&&b.y>0.)thing=vec4(.36,.25,.17,.6);
        else if(b.x<.14&&b.y>=1.24&&b.y<1.62&&abs(b.x-(b.y-1.24)*.5)<.012+px_)thing=vec4(.40,.36,.30,.6);
      }
      vec2 w_=vec2(mod(q.x+1.9,7.6)-3.8,q.y-2.05);float r_=length(w_),e_=atan(w_.y,w_.x);if(s==t.z&&thing.a<.2&&(r_<.13||r_<.34&&abs(fract(e_*1.9099)-.5)>.36))thing=vec4(r_<.13?vec3(.80,.47,.22):vec3(.66,.50,.24),.6);
    }
    if((!wide||bar_)&&z<s+.6&&f.y>.02&&f.y<2.13&&abs(f.x)<2.10)thing=textureLod(skin,vec3((vec2(mod(card,2.),floor(card*.5))+vec2(f.x/4.4+.5,f.y/2.2))*vec2(.5,.25),id>127.5?${CARD2}.:${CARD}.),clamp(log2(far*.05),0.,4.));
    if(bar_&&thing.a<.9){                               // stools along the counter, lamps hanging over it
      vec2 a=(p+d*(1.25/max(d.z,.02))).xy;a.x=mod(a.x,.85)-.425;if(max(abs(a.x)-.19,abs(a.y-.74)-.05)<0.)thing=vec4(.80,.24,.18,.6);else if(abs(a.x)<.03&&a.y<.72&&a.y>0.)thing=vec4(.72,.74,.74,.6);
      a=(p+d*(1.55/max(d.z,.02))).xy;a.x=mod(a.x+.6,1.7)-.85;float c_=(2.02-a.y)*1.1;if(abs(a.x)<.05+c_*.9&&a.y>1.80&&a.y<2.02)thing=vec4(1.,.90,.66,1.);else if(abs(a.x)<.012&&a.y>=2.02)thing=vec4(.2,.2,.2,.6);
    }
    vec3 bulb=wide?vec3(q.x,2.2,1.2):tv?vec3(-1.,.9,D-.7):vec3(card<4.5?1.0:-.2,1.75,D-1.3);
    vec3 b=q-bulb;float near=1./(.55+dot(b,b)*.55);
    vec3 warm=tv?mix(vec3(.36,.52,1.),vec3(.6,.72,1.),hash(floor(night_*2100.))):vInk,room=in_*(near*1.35+.16);
    if(thing.a>.2)room=thing.a>.8?thing.rgb*thing.rgb*(tv?vec3(1.6,2.,2.6):vec3(3.2)):thing.rgb*thing.rgb*(near*1.2+.2);
    room*=warm;
    float dayIn=(wide?.46:.14)+.34*exp(-s*.42);vec3 dim=(thing.a>.2?thing.rgb*thing.rgb:in_)*dayIn*(sky_+ground_)*open;
    float up=wide?1.:step(hash(h*31.+id*1.7),.72),lamp_=up*max(lit(vHour,night_,0.),wide?.26:0.);       // shops keep their lights on by day
    vec3 inside=room*lamp_*1.25+dim;
    // Curtains, half drawn, or a blind part of the way down
    vec2 e=vUv.zw;float m=hash(h*13.+id*.31),shut=m<.16?.52:.15+.13*hash(m*91.),fold=0.,cover=0.;vec3 cloth=g<.33?vec3(.74,.69,.56):g<.66?vec3(.52,.57,.52):vec3(.66,.50,.38);
    if(!wide){
      float side=min(e.x,1.-e.x)+.02*sin(e.y*3.);cover=smoothstep(shut+.012,shut-.012,side);fold=.80+.20*sin(side*(90.+40.*h)*(.6+shut)+sin(e.y*4.+h*9.)*.7)-.12*e.y;
      if(m>.62){float blind=step(1.-(.18+.4*fract(m*37.)),e.y);if(blind>.5){cover=1.;fold=.9;cloth=vec3(.72,.66,.50);}}
      cloth*=fold;inside=mix(inside,cloth*(warm*lamp_*.62+(sky_*.30+key_*shade*max(0.,n)*.22)*open),cover);
    }
    float F=.05+.95*rim;vec3 mirror=around(R,.6,night_)*scene_*.95*mix(.45,1.,open);if(wide){dim*=vec3(1.20,1.02,.80);inside=room*lamp_*1.25+dim;mirror=mix(vec3(dot(mirror,vec3(.3,.5,.2))),mirror,.45)*vec3(.88,1.,1.10);}
    o=inside*(1.-F)*.92+mirror*F*1.15+mirror*(wide?.20:.28)+key_*glint*2.;
    if(vKind.w>3.5){float k_=vKind.w-4.+.01;bool shut_=k_>31.5;if(shut_){k_-=32.;e.x=(e.x-.2)/.6;}vec2 many=vec2(mod(k_,8.),floor(k_/8.))+vec2(1.,1.),q_=min(e,1.-e),b_=abs(fract(e*floor(many)+.5)-.5)/floor(many),px_=fwidth(vUv.zw)*(shut_?1.7:1.)+1e-4;if(q_.x<0.)o=vPaint*(.8+.2*step(.12,fract(e.y*9.)))*light;else{   // bars thinner than a dot of the screen: as much of their colour as they cover
      vec2 r_=clamp((vec2(.05,.045)+px_*.5-q_)/px_,0.,1.),l_=clamp((vec2(.011,.012)+px_*.5-b_)/px_,0.,1.)*min(vec2(1.),vec2(.022,.024)/px_);
      o=mix(o,vec3(.44,.42,.36)*light,max(l_.x,l_.y));o=mix(o,vec3(.62,.59,.52)*light,max(r_.x,r_.y));}}      // from afar the frame is painted on
  }else if(K==${GLASS}){
    // Motor car glass: you see the far window through it when the way is clear, seats and dark otherwise
    vec3 d=-V;float clear=smoothstep(-.10,.06,d.y+.10)*.55+.34;vec3 through=around(d,2.,night_)*(scene_-.03)*.5*clear;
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
export const TONE = `vec3 townTone(vec3 c){c=max(c,0.);vec3 h=.6+.4*(1.-exp(-(c-.6)/.4));vec3 d=pow(mix(c,h,step(.6,c)),vec3(.4545));d=mix(vec3(dot(d,vec3(.30,.59,.11))),d,1.07);d=clamp(d,0.,1.);return mix(d,d*d*(3.-2.*d),.30);}   // shadows down, colours up: the paint box of the other maps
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
      b.m.geometry.dispose()
      b.m.dispose()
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

const LENS = mat(ENAMEL, 0xd9dcd2, { g: 0.95 }),
  LENS_ON = mat(ENAMEL, 0xf4eed8, { g: 0.95, e: hex(0xffe6b8), h: 0.3 }),
  RED_ON = { ...RED, h: 0.3 }

// ---- Street furniture and gardens ----
// Street trees: a trunk that forks, a crown of several leafy lobes
function broadleaf(k, shape) {
  const H = shape ? 7.6 : 8.8,
    m = paint(M.leaf, shape ? 0x72904c : 0x5f8246)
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
      paint(m, [0x608044, 0x6c8d4c, 0x57763c][(i + shape) % 3]),
      0.8,
      [0, H * 0.52, 0]
    )
  )
}
const maple = (k) => broadleaf(k, 0),
  elm = (k) => broadleaf(k, 1)
function fir(k) {
  const m = paint(M.leaf, 0x44634a)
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

// ---- Metis Oil: white enamel, two bays, an office with a glass corner, a thin roof over the pumps ----

// ---- The Amalthea: a picture house with a wedge of light over the pavement and its name up a fin ----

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

// ---- Small things along the kerb ----
// Telephone pole, 9 m, two arms, a transformer on some; wires leave along x
const ARMS = [
  [8.3, 1.05, 4],
  [7.5, 0.85, 4],
]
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

// ---- More motor cars ----

// ---- Landmarks ----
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
    b = mat(PLAIN, 0xe0d8c8, { g: 0.35 }),
    t = mat(PLAIN, 0xc9c0ae, { g: 0.3 }),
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
  k.light([0, 9, 6], 0xb8c8e0, { h: 0.17, reach: 14, power: 6, halo: 0 })
  k.lamps.push([...k.to([0, 9.2, 1.2]), 150, 165, 190, 5.5, round(255 * 0.17)])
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
// The bicycle of the garden on its stand, wheels up: for walls, trees and lamps. leans 9 degrees to the left
function bikeup(k) {
  k.at([0, 0.0, 0], [1, 0, 0], [0, 1, -0.16], () =>
    k.at([0, 0, 0.1], [1, 0, 0], [0, 1, -0.12], () => bike(k, true))
  )
  if (!k.far) k.rod(M.zinc, [-0.1, 0.28, 0.03], [-0.22, 0, 0.2], 0.01, 4)
}
// "Rain tonight 7:40": a board on the pavement, and a plate that hangs under a lamp. Both read from both sides
const RAINBG = 0xe4dcc6,
  RAININK = 0x24454c

// ---- The kit ----
// What stays of the old town: trees, the drive-in cinema, the ball field, the ford. The rest is in tomorrow.js
export const MODELS = {
  maple,
  elm,
  fir,
  sprinkler,
  flowers,
  parapet,
  pier,
  driveinscreen,
  speakerpost,
  backstop,
  bleachers,
  floodlight,
  scoreboard,
}
export const kept = {}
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

// What tomorrow.js builds with
export const TOOLS = {
  Kit,
  mat,
  paint,
  lamp,
  hex,
  M,
  path,
  wall,
  pane,
  window_,
  door,
  clump,
  board,
  cloth,
  tubes,
  cutout,
  rounded,
  band,
  mast,
  curve,
  both,
  solid: solidLetters,
  letters,
  script,
  neon,
  mix,
  clamp,
  smooth,
  unit,
  cross,
  dot,
  add,
  sub,
  dice,
  BODY,
  TOP,
  PLAIN,
  BREEZE,
  GRAVEL,
  STUCCO,
  PLANK,
  RIB,
  STONE,
  TILE,
  HEDGE,
  LEAF,
  TERRAZZO,
  RUBBLE,
  ROOM,
  STEEL,
  ENAMEL,
  GLASS,
  TUBE,
}
