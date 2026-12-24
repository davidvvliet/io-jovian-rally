// THE WAYS OF CALLISTO, what one sees of their ground. Rules: callisto-book.js. Takes the place of the engine's grey picture (routes-look.js); what is built there stands in launch-base.js.
//   lanes(scene,c,own)   one mesh for all lanes, own: the ones that only exist from the strike on (they get a mesh of their own)
// A lane is a row of cross sections. From its middle outwards: the floor, as wide as wheels can stand, then the ground beside it, up or down to the land.
// Light and frost as on the land (callisto.js). `track` tells the shader (surface.js, dustLand) where the wheels run.
import * as T from 'three'
import { clamp, lerp } from './mesh.js'
import { surfaceMaterial } from './surface.js'
import { SUN, rough, ponds } from './callisto.js'
import { rim } from './great.js'
const TOP = 0.32,
  STEP = 2.2,
  WHEELS = 1.5,
  ease = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  }
const BESIDE = [0.5, 1.4, 2.8, 4.6, 6.8, 9.6, 13] // metres from the edge of the floor
// What a lane looks like. slope: how steep the ground falls away beside it, bank: metres that dust lies heaped up along its edge, tone: how bright its dust is
const LOOK = {
  step: { bank: 0.45 },
  dish: { bank: 0.5 },
  floor: { bank: 0.3, tone: 0.9 },
  ejecta: { bank: 0.2 },
  knobs: { bank: 0.7, tone: 1.22 },
  crater: { slope: 1.4, bank: 0.1, ice: (u) => ease(0.12, 0.26, u) * (1 - ease(0.6, 0.66, u)) },
  rims: {
    slope: 3.2,
    bank: (side, u) => (side > 0 ? 0.8 * ease(6, 13, u) * (1 - ease(37, 43, u)) : 0),
    crest: true,
  }, // a bank on its right until the floor for the fallen lies there
  base: { bank: 0.35 },
  near: { bank: 0.25, track: (u) => ease(0.3, 0.46, u) },
  far: { bank: 0.3 },
}
// Where slabs or steel lie on it (launch-base.js) the ground is a hand lower: metres of the lane, and `under`: from there on it is the land below a trestle
const COVER = {
  base: [
    [64, 118, 0.12],
    [118, 250, 0],
    [490, 538, 0.12],
  ],
  far: [[0, 72, 0.12]],
}
const list = (c) => c.road.routes?.list ?? []
export function* lanesOn(scene, c, own = false) {
  const R = list(c).filter((r) => !r.d.wild && !r.d.own !== own)
  if (!R.length) return null
  const pond = ponds(c, own),
    flat = Math.hypot(SUN[0], SUN[2]),
    road = c.road,
    o = {},
    P = [],
    C = [],
    U = [],
    F = [],
    K = [],
    X = [],
    shade = scene.userData.shade ?? (() => 1),
    seen = scene.userData.seen ?? (() => 0)
  // Floor of the main road or of another lane at (x,z), where the ground beside lane r may not come up through it. 1e9 where there is none
  const floor = (x, z, r, s) => {
    let y = 1e9
    const p = c.project(x, z, s)
    if (Math.abs(p.side) < road.routes.rim(p.s, p.side) + 3.5) y = c.ground(x, z) - 0.25
    for (const t of list(c)) {
      if (t === r || (!t.d.wild && !t.d.own !== !r.d.own) || !t.inbox(x, z)) continue
      t.find(x, z)
      if (t.u >= 0 && t.u <= t.long && !t.hole(t.u) && Math.abs(t.q) < t.wide(t.u, t.q || 1) + WHEELS + 0.6)
        y = Math.min(y, t.top(t.u, t.q) - (t.d.wild ? TOP - 0.03 : 0.3))
    } // wild: one drives on the bare ground there, so a bank lies flat on it, no higher and no lower
    return y
  }
  // How bright the broken edge of a crater is at (u,q) of the way that leaps across it
  const brow = list(c).find((r) => LOOK[r.id]?.crest),
    crest = (r, u, q) => {
      let f = 0
      const w = Math.min(r.wide(u, -1), r.wide(u, 1)) + WHEELS
      for (const g of r.gaps) {
        const d = Math.hypot(u - (g[0] + g[1]) / 2, q) - (g[1] - g[0]) / 2
        if (d > -1.5 && d < 13)
          f = Math.max(
            f,
            ease(8.5, 2.2, d + 2.6 * (rough(u * 0.35, q * 0.45) - 0.3) + 1.2 * rough(q * 1.3, u * 0.9)) *
              ease(w + 7, w + 1.5, Math.abs(q) + 2.2 * rough(u * 0.4, g[0])) *
              0.9
          )
      }
      return f
    }
  // A sheet of n by m points. at(i,j) -> [x,y,z], look(i,j) -> [brightness, frost, track q, u, half width]. hide(i,j): this patch is left out
  const sheet = (n, m, at, look, hide, rightOf) => {
    const base = P.length / 3,
      Q = []
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) Q.push(at(i, j))
    const q = (i, j) => Q[clamp(i, 0, n - 1) * m + clamp(j, 0, m - 1)]
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const p = q(i, j),
          a = q(i + 1, j),
          b = q(i - 1, j),
          d = q(i, j + 1),
          e = q(i, j - 1),
          f = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
          g = [d[0] - e[0], d[1] - e[1], d[2] - e[2]]
        let x = f[1] * g[2] - f[2] * g[1],
          y = f[2] * g[0] - f[0] * g[2],
          z = f[0] * g[1] - f[1] * g[0]
        const l = (y < 0 ? -1 : 1) / (Math.hypot(x, y, z) || 1)
        x *= l
        y *= l
        z *= l
        const [tone, frost, tq, tu, tw, dark = 1] = look(i, j),
          s =
            Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2]) *
            lerp(1, shade(p[0], p[1] + 0.35, p[2]), dark) *
            tone,
          A = (0.035 + 0.075 * y) * tone,
          back = -(x * SUN[0] + z * SUN[2]) / flat
        P.push(p[0], p[1], p[2])
        U.push(p[0] / 14, p[2] / 14)
        C.push(A * 0.74 + 3.85 * s, A * 0.98 + 3.3 * s, A * 1.52 + 2.6 * s)
        F.push(
          frost < 0
            ? frost
            : Math.max(
                frost,
                ease(0.16, 0.4, back) * ease(0.12, 0.42, rough(p[0] * 0.055, p[2] * 0.055)) * 0.8
              ),
          seen(p[0], p[1], p[2], x, y, z)
        )
        K.push(tq, tu, tw, rightOf(i))
      }
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < m - 1; j++) {
        if (hide?.(i, j)) continue
        const k = base + i * m + j
        X.push(k, k + m, k + 1, k + m, k + m + 1, k + 1)
      }
  }
  for (const r of R) {
    yield
    const L = LOOK[r.id] ?? {},
      n = Math.max(4, Math.round(r.long / STEP)),
      h = r.long / n,
      rows = [],
      cover = (u) => (COVER[r.id] ?? []).find((v) => u >= v[0] && u < v[1])
    let broad = 0
    for (let i = 0; i <= n; i++) broad = Math.max(broad, r.wide(i * h, -1) + r.wide(i * h, 1))
    const M = Math.round(clamp(broad / 1.7, 8, 34)),
      B = BESIDE.length
    for (let i = 0; i <= n; i++) {
      const u = i * h,
        w = { [-1]: r.wide(u, -1), 1: r.wide(u, 1) },
        s = r.s(u),
        v = cover(u),
        off = (q) => {
          const a = r.point(u, q, o),
            m = c.project(a.x, a.z, s)
          return Math.abs(m.side) - road.half(m.s) + 0.12
        }
      // the wheels stand outside of where the middle can go, but no wider where the main road begins
      const mouth = r.own(u) < 0.02,
        out = mouth ? 0 : WHEELS * ease(0.0, 0.5, r.own(u))
      let a = -w[-1] - out,
        b = w[1] + out
      const cut = [false, false]
      if (mouth) {
        if (off(a) < 0 && off(b) < 0) {
          a = b = off(a) > off(b) ? a : b
          cut[0] = cut[1] = true
        } else
          for (const e of [0, 1])
            if (off(e ? b : a) < 0) {
              let lo = e ? b : a,
                hi = e ? a : b
              for (let k = 0; k < 14; k++) {
                const m = (lo + hi) / 2
                if (off(m) < 0) lo = m
                else hi = m
              }
              if (e) b = hi
              else a = hi
              cut[e] = true
            }
      }
      const p = r.point(u, 0, o)
      rows.push({
        u,
        s,
        w,
        a,
        b,
        cut,
        v,
        y: p.y,
        a0: p.a,
        land: c.ground(p.x, p.z),
        sun: (Math.cos(p.a) * SUN[0] + Math.sin(p.a) * SUN[2]) / flat,
      })
    }
    const hole = (i) => r.hole((i + 0.5) * h),
      J = 2 * B + M + 1
    const place = (i, j) => {
      const R = rows[i],
        f = j - B,
        trestle = R.v && !R.v[2]
      if (f >= 0 && f <= M) {
        const q = lerp(R.a, R.b, f / M),
          p = r.point(R.u, q, o),
          t = R.u / r.long
        if (trestle) return [p.x, Math.min(p.y + TOP - 0.7, c.ground(p.x, p.z) + 0.22), p.z]
        // what the wheels do not press down stands a little higher: in the deep dust of the knobs a good hand
        const loose = r.d.swept
          ? (0.17 * ease(r.d.swath(t, q) + 0.3, r.d.swath(t, q) + 1.3, Math.abs(q)) +
              0.1 * ease(r.d.swath(t, q) + 1.2, r.d.swath(t, q) + 2.8, Math.abs(q))) *
            ease(0.02, 0.05, t) *
            (1 - ease(0.86, 0.92, t))
          : 0
        // Where a mouth widens the way as far as over the floor of another one, its edge bends down onto that
        const past = Math.abs(q) - r.half(R.u) - 0.3
        let y = p.y + TOP + 0.05 - (R.v ? R.v[2] : 0) + loose
        if (past > 0 && r.own(R.u) >= 0.02 && r.kind !== 'catch')
          y = Math.min(y, lerp(y, floor(p.x, p.z, r, R.s) + TOP, ease(0, 1.4, past)))
        if (r.id === 'crater') y -= r.d.rise(R.u / r.long, q)
        // Behind the gap the way through the crater lies on the blanket of the strike, both as high: the blanket dips under it, or their triangles fight for every pixel
        if (r.id === 'ejecta') {
          const t = list(c).find((t) => t.id === 'crater')
          t.find(p.x, p.z)
          if (t.u > t.gaps[0][1] - 0.5 && t.u < t.long)
            y -=
              0.2 *
              ease(0, 1.2, t.wide(t.u, t.q || 1) + WHEELS - Math.abs(t.q)) *
              ease(-0.5, 1.5, t.u - t.gaps[0][1])
        }
        return [p.x, y, p.z]
      }
      const side = f < 0 ? -1 : 1,
        k = side < 0 ? -f - 1 : f - M - 1,
        d = BESIDE[k],
        edge = side < 0 ? R.a : R.b,
        p = r.point(R.u, edge + side * d, o),
        x = p.x,
        z = p.z,
        m = c.project(x, z, R.s),
        away = Math.abs(m.side) - road.routes.rim(m.s, m.side) - 3.4
      const land =
          c.ground(x, z) + lerp(0.24, -0.42, Math.min(d / 13, clamp(away / 7))) + (own ? rim(c, x, z) : 0),
        e = r.point(R.u, edge, o),
        y0 = e.y + TOP + 0.05
      {
        const e = side < 0 ? 0 : 1
        if (R.cut[e] && rows[Math.max(0, i - 1)].cut[e] && rows[Math.min(n, i + 1)].cut[e])
          return [x, y0 - 0.01, z]
      } // under the road, not drawn. Only the light at the edge asks for it
      // Behind its last gap the strip of the rims lies on the floor for the fallen: no banks of its own there, only an edge
      if (r.id === 'rims' && R.u > 120)
        return [e.x + (x - e.x) * 0.15, y0 - 0.04 - d * 0.5, e.z + (z - e.z) * 0.15]
      if (trestle || (r.id === 'far' && R.u < 50))
        return [x, Math.min(land - 0.02, floor(x, z, r, R.s) + TOP), z]
      const dam = typeof L.bank === 'function' ? L.bank(side, R.u) : (L.bank ?? 0) * clamp(r.own(R.u) * 3),
        heap =
          dam *
          Math.max(0, 1 - Math.abs(d - 1.4) / 1.5) *
          (R.cut[side < 0 ? 0 : 1] ? 0 : 1) *
          (0.75 + 0.5 * rough(x * 0.3, z * 0.3)),
        down = L.slope ?? 0.85
      let y = clamp(
        land,
        y0 - d * down * (1 + 0.25 * rough(R.u * 0.21 + side * 7, d)),
        y0 + d * (r.id === 'floor' ? 0.6 : 1.5)
      )
      y = Math.max(y, Math.min(y0 + heap, y + heap + 0.01))
      const wall =
        side > 0 && L.bank instanceof Function && dam > 0.05 && !R.cut[1]
          ? dam * (1.05 + 0.5 * rough(x * 0.3, z * 0.3))
          : 0
      if (wall) y = Math.max(y, y0 + wall * (d < 1.4 ? d / 1.4 : 1) - Math.max(0, d - 1.4) * 0.7)
      // Beside the main road no bank rises before the wheels of a kart that slides along the edge have room
      if (!own && !R.cut[side < 0 ? 0 : 1]) {
        const past = Math.abs(m.side) - road.limit(m.s, m.side) - 2
        if (past < 3) y = Math.min(y, c.at(m.s, m.side).y + 0.5 + 1.3 * Math.max(0, past) + wall * 2)
      }
      return [x, Math.min(y, floor(x, z, r, R.s) + TOP + wall * 2), z]
    }
    sheet(
      n + 1,
      J,
      place,
      (i, j) => {
        const R = rows[i],
          f = j - B,
          t = R.u / r.long,
          q = f < 0 ? R.a - BESIDE[-f - 1] : f > M ? R.b + BESIDE[f - M - 1] : lerp(R.a, R.b, f / M),
          w = Math.min(R.w[-1], R.w[1]) + WHEELS
        let frost = 0
        if (L.ice && Math.abs(q) < R.w[1] + 2.5) frost = L.ice(t) * (0.86 + 0.3 * rough(R.u * 0.13, q * 0.2))
        // the crest of a rim that throws a kart: frost, so that one sees from far where it ends
        // A piece of the round crest that bowls() of spires.js draws: ragged behind, thinning out to both sides
        if (L.crest) frost = Math.max(frost, crest(r, R.u, q))
        // The floor for the fallen begins beside that crest: it runs on over it. Not over the later ones, there it brakes, and what brakes may not look like firm ice
        if (r.id === 'floor' && brow) {
          const p = place(i, j)
          brow.find(p[0], p[2])
          if (brow.u > 0 && brow.u < 56) frost = Math.max(frost, crest(brow, brow.u, brow.q))
        }
        // The rim of the new crater is broken ice: its crest is the brightest thing far around
        if (own && L.ice && (f < 0 || f > M)) {
          const p = place(i, j),
            up = rim(c, p[0], p[2])
          if (up > 0.5) frost = Math.max(frost, ease(0.5, 3.2, up + 1.3 * rough(p[0] * 0.4, p[2] * 0.4)))
        }
        const deep =
            r.d.swept && t < 0.92 ? ease(r.d.swath(t, q) - 0.1, r.d.swath(t, q) + 0.6, Math.abs(q)) : 0,
          on =
            ((R.v && !R.v[2]) || frost > 0.5 ? 0 : L.track ? L.track(t) : 1) *
            (r.d.enter === 'fall' ? ease(5, 24, R.u + 5 * rough(q * 0.7, 3)) : 1) // nobody drives in at the front of a floor for the fallen: no tracks begin there
        // The picture of the road knows no shadow of the hills. Beside it that shadow begins softly
        let dark = 1
        if (r.own(R.u) < 0.9) {
          const p = place(i, j),
            m = c.project(p[0], p[2], R.s)
          dark = clamp((Math.abs(m.side) - road.half(m.s)) / 6)
        }
        // Deep dust that brakes lies on the lane itself, or beside a lane that does not brake. No tracks in it
        const soft = r.d.kind === 'catch' && r.d.drag
        let wet = 0
        if (soft || f < 0 || f > M) {
          const p = place(i, j)
          wet = pond(p[0], p[2])
          if (wet > 0.02 && frost < 0.5) frost = -wet
        }
        return [
          lerp(1, L.tone ?? 1, r.d.swept ? deep : r.d.enter === 'fall' ? ease(2, 20, R.u) : 1),
          frost,
          q,
          R.u,
          f < -1 || f > M + 1 || (soft && wet > 0.3)
            ? 0
            : on * (r.d.swept ? Math.min(w, r.d.swath(t, q) + 1.4) : w),
          dark,
        ]
      },
      (i, j) => {
        const f = j - B,
          R = rows[i],
          S = rows[i + 1]
        if (hole(i)) return true
        if (f < 0 || f >= M) {
          const e = f < 0 ? 0 : 1
          return R.cut[e] && S.cut[e]
        }
        return R.b - R.a < 0.02 && S.b - S.a < 0.02
      },
      (i) => rows[i].sun
    )
    // ---- the new crater lies lower than the main road beside it. Between them stands a broken face of ice: from the rim of what is left of the road's rubble, or of the tarmac itself, down to the floor
    if (r.id === 'crater') {
      const from = 46,
        till = r.gaps[0][0] - 1,
        n = Math.round((till - from) / 0.8),
        J = 8,
        H = [0.13, 0, -0.1, -0.3, -0.55, -0.78, -0.93, -1.02],
        W = [-0.35, 0.05, 0.16, 0.27, 0.42, 0.62, 0.84, 1.1],
        E = []
      for (let i = 0; i <= n; i++) {
        const u = lerp(from, till, i / n),
          s = r.s(u),
          side = (q) => {
            const a = r.point(u, q, o)
            return c.project(a.x, a.z, s)
          }
        let q = r.wide(u, 1) + 0.25,
          m = side(q)
        if (Math.abs(m.side) < road.half(m.s)) {
          let lo = q - 8,
            hi = q
          for (let k = 0; k < 14; k++) {
            const f = (lo + hi) / 2
            Math.abs(side(f).side) < road.half(m.s) ? (hi = f) : (lo = f)
          }
          q = lo
          m = side(q)
        }
        const low = r.top(u, q) + TOP + 0.05 - r.d.rise(u / r.long, q),
          high = c.at(m.s, m.side).y
        E.push([u, q, Math.max(0, high - low), low])
      }
      const spot = (i, j) => {
        const [u, q0, h, low] = E[i],
          jag = 0.55 * rough(u * 0.9, 3) + 0.3 * rough(u * 2.3, 8),
          q = q0 - (W[j] * (0.45 + 0.62 * h) + (j ? jag * Math.min(1, h) * (1 - (0.5 * j) / J) : 0)),
          a = r.point(u, q, o),
          e = j < 2 ? 0 : rough(u * 1.9 + j * 5, j * 2.1) * 0.16 * Math.min(1, h)
        return [
          a.x,
          j < 1 ? low + h - 0.03 : low + h + H[j] * h + (j === 1 ? 0.05 : 0) + e * h - (h < 0.12 ? 0.2 : 0),
          a.z,
        ]
      }
      sheet(
        n + 1,
        J,
        spot,
        (i, j) => [j < 2 ? 1.15 : 1.02, 0.9, 9, 0, 0, 1],
        (i) => E[i][2] < 0.12 && E[i + 1][2] < 0.12,
        () => 0
      )
    }
    // ---- where the ground ends in the air: the broken face below the edge
    for (const g of r.gaps)
      for (const [u, to] of [
        [g[0], 1],
        [g[1], -1],
      ]) {
        if (COVER[r.id]) continue
        // No face where the ground does not break off: another floor lies as high there
        {
          const a = r.point(u + (to < 0 ? 1 : -1), 0, o)
          let flush = false
          for (const t of list(c))
            if (t !== r && t.inbox(a.x, a.z)) {
              t.find(a.x, a.z)
              if (
                t.u > 0 &&
                t.u < t.long &&
                Math.abs(t.q) < t.wide(t.u, t.q || 1) &&
                Math.abs(a.y - t.top(t.u, t.q)) < 0.45
              )
                flush = true
            }
          if (flush) continue
        }
        const w = [r.wide(u, -1) + WHEELS + 2.6, r.wide(u, 1) + WHEELS + 2.6],
          D = [0, 0.35, 1.1, 2.4, 4.2, 6.6],
          N = 13
        sheet(
          D.length,
          N,
          (i, j) => {
            const q = lerp(-w[0], w[1], j / (N - 1)),
              a = r.point(u, q, o),
              g0 = c.ground(a.x, a.z) - 0.6,
              y = Math.max(g0, a.y + TOP + 0.05 - D[i] - Math.max(0, Math.abs(q) - w[0] + 2.2) * 0.8),
              f = to * (0.12 + D[i] * (0.3 + 0.22 * rough(j * 1.7, i * 2.3)))
            return [a.x + Math.sin(a.a) * f, y, a.z - Math.cos(a.a) * f]
          },
          (i) => [i ? 0.9 : 1.1, i < 1 ? 0.9 : 0.2, 0, 0, 0],
          null,
          () => 0
        )
      }
    // ---- on the tarmac the lane begins as two ruts that others have driven down to the ice. One sees them from far off, where the opening itself is still flat
    for (const f of [-1.22, 1.22]) {
      let last = null
      for (let i = 0; i <= n * 2; i++) {
        const u = (i * h) / 2,
          own = r.own(u) > 0.02,
          p = r.point(u, f + 0.55 * Math.sin(u * 0.061) + 0.34 * Math.sin(u * 0.143 + 1.3), o),
          m = c.project(p.x, p.z, r.s(u)),
          e = Math.min(u, r.long - u)
        if (own || Math.abs(m.side) > road.half(m.s) + 0.2 || e < 1) {
          last = null
          continue
        }
        const w =
            Math.max(0.02, 0.13 + 0.15 * rough(u * 0.55, f * 3)) *
            ease(1, 18, e) *
            (rough(u * 0.17, f * 7) > -0.1 ? 1 : 0.1),
          y = c.ground(p.x, p.z) + TOP + 0.045,
          X0 = Math.cos(p.a) * w,
          Z0 = Math.sin(p.a) * w,
          s = SUN[1] * 0.62,
          k = P.length / 3
        for (const q of [-1, 1]) {
          P.push(p.x + X0 * q, y, p.z + Z0 * q)
          U.push(p.x / 14, p.z / 14)
          C.push(0.026 + 3.85 * s, 0.034 + 3.3 * s, 0.053 + 2.6 * s)
          F.push(1, 0)
          K.push(0, u, 0, 0)
        }
        if (last !== null) X.push(last, last + 1, k, k, last + 1, k + 1)
        last = k
      }
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, a, k] of [
    ['position', P, 3],
    ['color', C, 3],
    ['uv', U, 2],
    ['frost', F, 2],
    ['track', K, 4],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(a, k))
  g.setIndex(X)
  const mat = surfaceMaterial(c.id, 'lane')
  mat.side = T.DoubleSide
  const m = new T.Mesh(g, mat)
  m.name = 'ways'
  scene.add(m)
  return { lanes: m, parts: {}, ground: m }
}
