// What the eruption lap puts on the road (rules in eruption.js): a barrier with arrow boards, a steel deck on trestle
// legs and the launcher at its end. All built with the course and hidden until the volcano blows, so it costs
// nothing before that and five draw calls after.
//   const show=launcher(scene,c,er);  show(time,er) every frame;  show.dispose() leaves the scene as it was
import * as T from 'three'
import { Batch, clamp, lerp, random } from './mesh.js'
import { groundSheet } from './road.js'
import { FUNNEL } from './eruption.js'

const steel = 0x4b505c,
  pale = 0x8d919b,
  dark = 0x23262e,
  rust = 0x6d4630,
  black = 0x15161a,
  amber = 0xffae1a,
  concrete = 0x9a948c,
  soot = 0x5c544e
const RUNUP = 28 // metres before the lip where the launcher starts
const TOP = 0.32 // surface above course.ground, as everywhere on the road
export function launcher(scene, c, er) {
  const root = new T.Group(),
    b = new Batch(),
    lit = new Batch(),
    rnd = random(9107),
    lip = er.lip,
    W = er.half
  scene.add(root)
  const at = (t, q, y = 0) => {
    const p = er.at(Math.min(t, lip - 0.001), q)
    return [p.x, er.deck(Math.min(t, lip - 0.001)) + TOP + y, p.z]
  }
  const land = (x, z) => c.land(x, z) + TOP - 0.3
  const bar = (col, A, B, w, to = b) => {
    // a square beam between two points
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]],
      l = Math.hypot(...d)
    to.at(
      [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2],
      [-Math.asin(d[1] / l), Math.atan2(d[0], d[2]), 0],
      () => to.box(col, [0, 0, 0], [w, w, l])
    )
  }
  // ---- plating, in the material of the steel bridges
  const sheet = (w, h, i, j, fn) => root.add(groundSheet(scene, 0, w, h, i, j, fn, 'deck'))
  sheet(1, lip, 8, lip, (u, t, i, j) => {
    const q = lerp(-W, W, u),
      p = at(t, q),
      wear = 0.07 * Math.exp(-((Math.abs(q) - 2.1) ** 2) * 1.4),
      k = 0.92 + 0.05 * Math.sin(j * 2.4) - wear - 0.16 * (i === 0 || i === 8)
    return [p[0], p[1] - (j ? 0 : 0.09), p[2], q / 8.7, t / 8.7, k]
  })
  // ---- both sides: kerb, parapet, girder, and a truss below it where there is room
  for (const q of [-1, 1])
    for (let t = 0; t < lip; t++) {
      const F = (col, o0, y0, o1, y1, t0 = t, t1 = t + 1) =>
        b.face(
          col,
          at(t0, q * (W + o0), y0),
          at(t1, q * (W + o0), y0),
          at(t1, q * (W + o1), y1),
          at(t0, q * (W + o1), y1)
        )
      F(Math.floor(t / 2) % 2 ? 0xc98a1c : black, -0.1, 0, -0.1, 0.3)
      F(pale, -0.1, 0.3, 0.24, 0.3)
      F(steel, 0.24, 0.3, 0.24, -0.18)
      F(0x3a3e48, 0.3, -0.18, 0.3, -1.25)
      F(pale, 0.3, -0.18, 0.5, -0.18)
      F(rust, 0.5, -1.25, 0.05, -1.25)
      F(0x5d626d, 0.5, -1.17, 0.5, -1.33)
      for (const y of [0.66, 1.04]) F(0xa9afb8, 0.05, y, 0.05, y + 0.07)
      if (t % 2 === 0) {
        const A = at(t, q * (W + 0.07))
        bar(steel, A, [A[0], A[1] + 1.1, A[2]], 0.12)
        const B = at(t, q * (W + 0.36))
        bar(0x565b66, [B[0], B[1] - 0.2, B[2]], [B[0], B[1] - 1.25, B[2]], 0.09)
      }
      if (t % 8 === 4) {
        const A = at(t, q * (W + 0.07), 1.2)
        lit.box(0xffb648, A, [0.2, 0.16, 0.2], [0, 0, 0], 0, -1)
      }
    }
  const room = (t) => {
    const p = er.at(t)
    return er.deck(t) - c.land(p.x, p.z)
  }
  const DEEP = 2.9 // of the truss
  for (let t = 30; t < lip - 1; t += 4) {
    const u = Math.min(t + 4, lip - 0.4),
      low = clamp((room(t) - 1.5) / 5) * DEEP,
      next = clamp((room(u) - 1.5) / 5) * DEEP
    bar(dark, at(t, -W, -0.75), at(t, W, -0.75), 0.36)
    if (low < 0.7) continue
    for (const q of [-1, 1]) {
      const o = q * (W - 0.3)
      bar(steel, at(t, o, -1.2 - low), at(u, o, -1.2 - next), 0.3)
      bar(steel, at(t, o, -1.2), at(t, o, -1.2 - low), 0.2)
      bar(0x5d626d, at(t, o, -1.2 - low), at(u, o, -1.2), 0.17)
    }
    bar(dark, at(t, -W + 0.3, -1.2 - low), at(t, W - 0.3, -1.2 - low), 0.2)
  }
  // ---- trestles: splayed legs on concrete feet, braced across
  for (let t = lip - 3; t > 30; t -= 14) {
    const p = er.at(t),
      y = er.deck(t) - 1.2,
      g = c.land(p.x, p.z)
    if (y - g < 3) continue
    const foot = (q) => {
        const f = er.at(t, q * (W - 0.4 + (y - g) * 0.13))
        return [f.x, land(f.x, f.z), f.z]
      },
      head = (q) => at(t, q * (W - 0.4), -1.3)
    const A = [foot(-1), head(-1)],
      B = [foot(1), head(1)],
      on = (L, u) => L[0].map((v, i) => lerp(v, L[1][i], u))
    for (const L of [A, B]) {
      bar(steel, L[0], L[1], 0.52)
      bar(pale, on(L, 0.02), on(L, 0.98), 0.3)
      b.at([L[0][0], L[0][1] + 0.35, L[0][2]], [0, -p.a, 0], () => {
        b.box(concrete, [0, 0, 0], [2, 1.7, 2])
        b.box(soot, [0, -0.5, 0], [2.3, 1, 2.3])
      })
    }
    const n = Math.max(1, Math.round((y - g) / 5.5))
    for (let i = 0; i < n; i++) {
      bar(0x5d626d, on(A, i / n + 0.03), on(B, (i + 1) / n - 0.03), 0.2)
      bar(0x5d626d, on(B, i / n + 0.03), on(A, (i + 1) / n - 0.03), 0.2)
      bar(steel, on(A, (i + 1) / n - 0.03), on(B, (i + 1) / n - 0.03), 0.24)
    }
  }
  // ---- the end: a hazard face under the lip, floodlit from below by the lake
  for (let i = 0; i < 13; i++) {
    const a = lerp(-W, W, i / 13),
      z = lerp(-W, W, (i + 1) / 13),
      e = lip - 0.002
    b.face(i % 2 ? 0xc98a1c : black, at(e, a, 0.02), at(e, z, 0.02), at(e, z, -0.62), at(e, a, -0.62))
    b.face(rust, at(e, a, -0.62), at(e, z, -0.62), at(e, z, -1.3), at(e, a, -1.3))
  }
  for (const q of [-1, 1]) {
    const A = at(lip - 0.3, q * (W + 0.3))
    b.at(A, [0, -er.P[lip].a, 0], () => {
      b.box(dark, [0, 1.3, 0], [0.62, 3.1, 0.62])
      for (const y of [0.6, 1.2, 1.8]) b.box(amber, [0, y, 0], [0.66, 0.28, 0.66])
    })
    lit.box(0xff5a30, [A[0], A[1] + 2.95, A[2]], [0.5, 0.24, 0.5], [0, 0, 0], 0, -1)
  }

  // ---- the barrier: concrete blocks from the edge of the road to the deck, with arrow boards on them
  const road = (s, o, y = 0) => {
    const p = c.at(s, o)
    return [p.x, c.land(p.x, p.z) + TOP + y, p.z]
  }
  const wall = (from, edge) => {
    // edge(s): offset of the face towards the road
    for (let s = from, i = 0; s < FUNNEL[1] - 0.4; s += 2.6, i++) {
      const e = Math.min(s + 2.5, FUNNEL[1]),
        A = road(s, edge(s)),
        B = road(e, edge(e)),
        out = edge(s) < c.road.half(s) - 6 ? -1 : 1
      const N = [Math.cos(c.at(s).a) * out, Math.sin(c.at(s).a) * out],
        X = (P, o, y) => [P[0] + N[0] * o, P[1] + y, P[2] + N[1] * o]
      const prof = [
          [0, -0.1],
          [0.03, 0.2],
          [0.22, 0.42],
          [0.28, 1],
          [0.62, 1],
          [0.68, 0.42],
          [0.9, 0.2],
          [0.9, -0.1],
        ],
        col = i % 2 ? 0xb9b1a6 : 0xb5481c
      for (let k = 0; k < 7; k++)
        b.face(
          k === 3 ? 0xd2cabd : col,
          X(A, ...prof[k]),
          X(B, ...prof[k]),
          X(B, ...prof[k + 1]),
          X(A, ...prof[k + 1]),
          true
        )
      for (const P of [A, B]) b.face(0x6f675e, ...[0, 2, 4, 7].map((k) => X(P, ...prof[k])))
    }
  }
  const L = (s) => er.funnel(s)[0] - 1.35,
    R = (s) => er.funnel(s)[1] + 1.35
  wall(FUNNEL[0], L)
  wall(lerp(...FUNNEL, 0.5), R)
  // Chevrons pointing right, towards the traffic
  const arrow = (to, w, h, z) =>
    [
      [1, 1],
      [1, -1],
    ].forEach(([, k]) =>
      to.face(0xffffff, [-0.62 * w, k * h, z], [-0.1 * w, k * h, z], [0.62 * w, 0, z], [0.1 * w, 0, z])
    )
  const chev = new Batch()
  for (let i = 0; i < 6; i++) {
    const s = FUNNEL[0] + 5 + i * 7.6,
      p = road(s, L(s) - 0.75)
    b.at(p, [0, -c.at(s).a + 0.12, 0], () => {
      b.box(black, [0, 1.95, 0], [2.5, 1.75, 0.16])
      b.box(steel, [0, 2.88, 0], [2.6, 0.12, 0.24])
      b.box(steel, [0, 1.02, 0], [2.6, 0.12, 0.24])
      for (const x of [-0.95, 0.95]) b.box(steel, [x, 0.7, -0.12], [0.12, 1.4, 0.12])
    })
    chev.at(p, [0, -c.at(s).a + 0.12, 0], () =>
      chev.at([0, 1.95, 0], [0, 0, 0], () => arrow(chev, 1.25, 0.68, 0.1))
    )
  }
  // The board over the road changes its mind: no jump and no short cut on this lap, everyone to the right
  const sign = c.jumps.at(-1).s - 60,
    g = c.at(sign)
  b.at([g.x, c.land(g.x, g.z) + TOP, g.z], [0, -g.a, 0], () => {
    b.box(0x0b0d12, [0, 8.25, 0.66], [17.3, 4.35, 0.1], undefined, 0, -1)
    for (const y of [6.2, 10.3]) b.box(0xff3b14, [0, y, 0.73], [16.9, 0.14, 0.04], undefined, 0, -1)
  })
  chev.at([g.x, c.land(g.x, g.z) + TOP + 8.25, g.z], [0, -g.a, 0], () => {
    for (let i = 0; i < 5; i++) chev.at([-6.4 + 3.2 * i, 0, 0], [0, 0, 0], () => arrow(chev, 2.2, 1.5, 0.74))
  })
  // ---- the launcher: arrows in the plating that run towards the lip
  for (let t = lip - 27; t < lip - 1.5; t += 3.1)
    for (const k of [-1, 1])
      chev.face(
        0xffffff,
        at(t, k * 4.2, 0.035),
        at(t + 1.15, k * 4.2, 0.035),
        at(t + 3.05, 0, 0.035),
        at(t + 1.9, 0, 0.035)
      )
  for (const k of [-1, 1])
    for (let t = lip - 27; t < lip - 1; t += 1)
      chev.face(
        0xffffff,
        at(t, k * 5.5, 0.035),
        at(t + 0.8, k * 5.5, 0.035),
        at(t + 0.8, k * 5.8, 0.035),
        at(t, k * 5.8, 0.035)
      )
  // ---- "BOOST": the gap is where a full bank pays. A board over the start of the launcher, and paint before it.
  // Letters are strokes on a grid 3 wide and 5 high: [x, y, width, height]
  const O = [
      [0, 0, 0.8, 5],
      [2.2, 0, 0.8, 5],
      [0.8, 0, 1.4, 0.9],
      [0.8, 4.1, 1.4, 0.9],
    ],
    word = [
      [
        [0, 0, 0.8, 5],
        [0.8, 0, 1.5, 0.9],
        [0.8, 2.05, 1.5, 0.9],
        [0.8, 4.1, 1.5, 0.9],
        [2.2, 0.5, 0.8, 1.8],
        [2.2, 2.7, 0.8, 1.8],
      ],
      O,
      O,
      [
        [0, 0, 3, 0.9],
        [2.2, 0.9, 0.8, 1.15],
        [0, 2.05, 3, 0.9],
        [0, 2.95, 0.8, 1.15],
        [0, 4.1, 3, 0.9],
      ],
      [
        [1.1, 0, 0.8, 4.1],
        [0, 4.1, 3, 0.9],
      ],
    ]
  const spell = (fn) => word.forEach((l, i) => l.forEach(([x, y, w, h]) => fn(i * 3.8 - 9.1 + x, y, w, h))) // 18.2 wide, middle at 0
  const gold = 0xffbd23
  spell((x, y, w, h) => {
    // on the plating, stretched to read from a kart
    const Q = (a, z) => at(lip - RUNUP - 13 + z * 1.9, a * 0.42, 0.034)
    for (let k = 0; k < h; k++) {
      const g = Math.min(k + 1, h)
      b.face(0xd99a1c, Q(x, y + k), Q(x + w, y + k), Q(x + w, y + g), Q(x, y + g))
    }
  })
  {
    const g = er.at(lip - RUNUP),
      y = er.deck(lip - RUNUP) + TOP
    b.at([g.x, y, g.z], [0, -g.a, 0], () => {
      for (const q of [-1, 1]) {
        b.box(dark, [q * (W + 0.75), 3.6, 0], [0.7, 9.4, 0.9])
        b.box(steel, [q * (W + 0.75), 3.6, 0.46], [0.42, 9, 0.06])
        for (const h of [1, 1.7, 2.4]) b.box(amber, [q * (W + 0.75), h, 0], [0.78, 0.32, 0.98])
        b.box(steel, [q * (W - 0.5), 6.3, 0], [0.3, 3.2, 0.4], [0, 0, q * 0.8])
      }
      b.box(dark, [0, 7.9, 0], [2 * W + 1.6, 2.75, 0.6])
      b.box(0x0b0d12, [0, 7.9, 0.31], [2 * W + 1, 2.4, 0.06], undefined, 0, -1)
      for (const h of [6.62, 9.18]) b.box(steel, [0, h, 0.1], [2 * W + 1.6, 0.16, 0.8])
    })
    lit.at([g.x, y, g.z], [0, -g.a, 0], () => {
      spell((x, h, w, k) =>
        lit.box(
          gold,
          [(x + w / 2) * 0.42, 7.16 + (h + k / 2) * 0.34, 0.36],
          [w * 0.42, k * 0.34, 0.05],
          [0, 0, 0],
          0,
          -1
        )
      )
      for (const q of [-1, 1])
        for (let i = 0; i < 5; i++)
          lit.box(0xffe27a, [q * (4.75 + i * 0.44), 8, 0.36], [0.28, 1.5, 0.05], [0, 0, -0.18], 0, -1)
    })
  }
  b.finish(root)
  lit.finish(root)
  // Lights run along each group: the shader finds its phase in x (boards) or along the deck, written per vertex as uv.x
  const m = chev.finish(
    root,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { now: { value: 0 } },
      vertexShader:
        'attribute float phase;varying float f;varying float far;void main(){f=phase;vec4 p=modelViewMatrix*vec4(position,1.);far=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `uniform float now;varying float f;varying float far;
      void main(){
        float run=fract(f-now),on=pow(run,2.2);
        vec3 c=mix(vec3(.42,.09,.015),vec3(1.25,.62,.13),on);
        gl_FragColor=vec4(c,1.);
      }`,
    })
  )
  // phase: boards light up one after the other, arrows on the deck chase towards the lip
  const pos = m.geometry.attributes.position,
    f = new Float32Array(pos.count),
    board = 6 * 8
  for (let i = 0; i < pos.count; i++) {
    if (i < board) f[i] = Math.floor(i / 8) / 6
    else if (i < board + 40) f[i] = Math.floor((i - board) / 8) / 5
    else f[i] = er.find(pos.getX(i), pos.getZ(i), lip - 28, lip).t / 12.4
  }
  m.geometry.setAttribute('phase', new T.BufferAttribute(f, 1))
  root.visible = false
  // The old ramp and the paint that leads to it and to the cut go when the diversion comes
  const { rail } = scene.userData
  let gone = null
  const clear = () => {
    const ix = rail.geometry.index
    gone = []
    for (const [i, j] of rail.userData.marked ?? []) {
      gone.push([i, ix.array.slice(i, j)])
      ix.array.fill(0, i, j)
      ix.addUpdateRange(i, j - i)
    }
    ix.needsUpdate = true
  }
  const show = (time, rules) => {
    if (rules.up && !gone) clear()
    root.visible = rules.up
    m.material.uniforms.now.value = (time * 1.35) % 1
  }
  show.dispose = () => {
    const ix = rail.geometry.index
    for (const [i, was] of gone ?? []) {
      ix.array.set(was, i)
      ix.addUpdateRange(i, was.length)
    }
    if (gone) ix.needsUpdate = true
    gone = null
    scene.remove(root)
    root.traverse((o) => o.geometry?.dispose())
    m.material.dispose()
  }
  return show
}
