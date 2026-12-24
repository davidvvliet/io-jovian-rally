// Room beside a wall. The rules let the middle of a kart come .17 m from the edge of a lane, so that 1.5 m of its body stood outside of it, in the kerb.
//   margin(routes)     Io's lanes, once, when they are laid. ROOM: so many metres lie between the limit and the kerb now. The limit moves in for them as long as LEAST metres are left
//                      from the middle to it (two karts pass each other there), for the rest the kerb moves out. On the rafts, on the terrace (.8 m less on its left cost very good three of four goes over it), and on ways in and out (WAY, else 30 m), only the kerb moves
//   strip.drawn(u,q)   metres from the middle to where its floor ends in the picture, for renderers. wide(u,q) is for those who drive
//   strip.room(u,q)    0..1, how much of that room is there. It begins within 2 m of a wall's end, and the kerb rises with it. Along an open edge there is none: who stands on rock does not fall
const ROOM = { tube: 1, rafts: 1.05, slag: 1.2, gully: 1.1, terrace: 1.25 },
  KEEP = { rafts: [1, 1], terrace: [1, 1] },
  LEAST = 3.2,
  GENTLE = 0.12,
  STEEP = 1,
  WAY = { tube: [70, 40], terrace: [5, 30] }
// Over a leap the ceiling is the rock one sees, as heights in a grid along the lane that leaps (rock:{u,q,du,dq,H}, written by roofs.mjs). The lane's own ceiling is told in metres from its floor, and that falls away
// there faster than a ceiling may rise: it hung 7 m too low over the gap, and beside the lane the low arch of the river counted already. Who hopped at the edge hit rock that is not there and lost a quarter of his speed
function leaps(list) {
  for (const r of list) {
    const g = r.d.rock
    if (!g) continue
    const n = g.H.length,
      m = g.H[0].length,
      o = {}
    const high = (u, q) => {
      const a = (u - g.u) / g.du,
        b = (q - g.q) / g.dq
      if (a < 0 || a > n - 1 || b < 0 || b > m - 1) return null
      const i = Math.min(n - 2, a | 0),
        j = Math.min(m - 2, b | 0),
        x = a - i,
        y = b - j,
        H = g.H
      return (
        (H[i][j] * (1 - y) + H[i][j + 1] * y) * (1 - x) + (H[i + 1][j] * (1 - y) + H[i + 1][j + 1] * y) * x
      )
    }
    for (const t of list)
      if (t === r || (t.d.kind === 'catch' && t.begins === r.begins && t.roof.length)) {
        const old = t.ceil
        // q comes from the last find(): lid() and over() ask right after it. For any other place the lane's own ceiling counts
        t.ceil = function (u) {
          const c = old.call(this, u)
          if (!(c < 1e9) || u !== this.u) return c
          let h
          if (t === r) h = high(u, this.q)
          else {
            const p = t.point(u, this.q, o),
              a = r.u,
              b = r.q
            r.find(p.x, p.z)
            h = high(r.u, r.q)
            r.u = a
            r.q = b
          }
          return h === null ? c : Math.max(c, h - this.top(u, this.q))
        }
      }
  }
}
// The main road's limit opens wide where somebody can fall from a way, but between s 324 and 340 it shut to 16 m on the inside of the bend: there it fell 1 m per metre, and s runs in steps of 2 m
// that far inside. Who drove out there was pushed 1.3 m in one tick. Now it closes gently, down to the gully's wall: [s, metres], straight lines between them
const OPEN = [
  [322, 24.4],
  [332, 20.3],
  [339, 20.3],
  [342, 23.1],
]
function open(road, c) {
  for (let k = 1; k < OPEN.length; k++) {
    const [a, x] = OPEN[k - 1],
      [b, y] = OPEN[k]
    for (let i = Math.ceil(a / c.size); i * c.size <= b; i++)
      road.push(i, 1, x + ((y - x) * (i * c.size - a)) / (b - a))
  }
}
// Where a kerb runs in slantwise, a kart that points along the lane has its nose in it before its middle reaches the limit: more room there. Lane: side, [metre, metres more]
const MORE = {
  tube: [
    -1,
    [
      [66, 0],
      [68, 1.3],
      [70, 1.3],
      [73, 0.9],
      [80, 0.5],
      [88, 0],
    ],
  ],
}
const more = (id, q, u) => {
  const [k, T] = MORE[id] ?? []
  if (k !== q || u <= T[0][0] || u >= T.at(-1)[0]) return 0
  const i = T.findIndex((t) => t[0] > u),
    [a, x] = T[i - 1],
    [b, y] = T[i]
  return x + ((y - x) * (u - a)) / (b - a)
}
const taper = (C, k) => {
  for (let i = 1; i < C.length; i++) C[i] = Math.min(C[i], C[i - 1] + k)
  for (let i = C.length - 2; i >= 0; i--) C[i] = Math.min(C[i], C[i + 1] + k)
  return C
}
export function margin(list) {
  leaps(list)
  const c = list[0]?.c
  if (c?.road) open(c.road, c)
  for (const r of list) {
    const m = ROOM[r.id]
    if (!m) continue
    const keep = KEEP[r.id],
      [a, b] = WAY[r.id] ?? [30, 30],
      o = {},
      at = (i) => i * r.h
    const room = [-1, 1].map((q, g) => {
      const C = taper(
          Float64Array.from({ length: r.n }, (_, i) =>
            at(i) > 2 && at(i) < r.long - 2 && r.wall(at(i), q * r.wide(at(i), q)) ? m : 0
          ),
          STEEP * r.h
        ),
        A = g ? r.R : r.L
      if (!keep?.[g]) {
        const I = taper(
          Float64Array.from({ length: r.n }, (_, i) =>
            Math.min(
              C[i],
              Math.max(0, r.wide(at(i), q) - LEAST),
              Math.max(0, GENTLE * (at(i) - a)),
              Math.max(0, GENTLE * (r.long - b - at(i)))
            )
          ),
          GENTLE * r.h
        )
        for (let i = 0; i < r.n; i++) A[i] -= I[i]
      }
      for (let i = 0; i < r.n; i++) {
        const e = more(r.id, q, at(i))
        A[i] -= e
        C[i] += e
      }
      return C
    })
    r.drawn = (u, q) => r.wide(u, q) + r.mix(room[q < 0 ? 0 : 1], u)
    r.room = (u, q) => Math.min(1, r.mix(room[q < 0 ? 0 : 1], u) / m)
    // Where it begins and ends on another lane, its ground ends where that one's does: with its wall, and before the back of its kerb
    if (r.begins || r.ends)
      for (const [q, A] of [
        [-1, r.L],
        [1, r.R],
      ])
        for (let i = 0; i < r.n; i++) {
          const u = at(i),
            t = r.base(u)
          if (!t) continue
          let p = r.point(u, 0, o)
          t.find(p.x, p.z)
          const on = t.u > 0 && t.u < t.long && Math.abs(t.q) < t.wide(t.u, t.q)
          for (let k = 0; k < 80; k++) {
            p = r.point(u, q * r.wide(u, q), o)
            t.find(p.x, p.z)
            if (!(t.u > 0 && t.u < t.long) || !t.wall(t.u, t.q) || Math.abs(t.top(t.u, t.q) - p.y) > 2.5)
              break
            const out = Math.abs(t.q) - t.wide(t.u, t.q)
            if (
              t.q * q > 0 ? !on || out <= 0 : out > (u < r.long / 2 ? 4.4 : 3.2) || out < 0 || r.loose(u, q)
            )
              break
            A[i] -= 0.05
          }
        }
  }
}
