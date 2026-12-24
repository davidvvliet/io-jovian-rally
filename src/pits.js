// The bowls of the shower (shower.js, falls), cut into the land itself: the same regolith, the same light, clean ice where the wall broke open. No edge where they end.
//   pits(scene,c,falls,u)   one mesh, one draw call. It takes the triangles there out of the land and shows them untouched until the strike, the bowl from then on.
//                           falls: [s,side,when,size], when -1: with the big one. u: {t,age} of the shower. The land and its light come from callisto.js (scene.userData)
import * as T from 'three'
import { clamp, lerp, random, TAU } from './mesh.js'
import { surfaceMaterial } from './surface.js'
import { SUN, rough } from './callisto.js'
const ease = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  },
  FINE = 6,
  { sin, cos, hypot, max, min, abs } = Math
export function bowls(c, falls) {
  const l = []
  for (const [s, side, t, f] of falls) {
    const p = c.at(s, side),
      d = c.project(p.x, p.z).d,
      r = 0.86 * min(8.85, 0.47 * (d - 9), 7 * f)
    if (r >= 1.7) l.push({ x: p.x, z: p.z, r, out: min(2.2 * r, d - 10.6), t, k: l.length * 7.3 })
  }
  return l
}
// Metres the ground stands higher than before at (x,z) of bowl b: deep floor, a wall as steep as loose ground holds, a crest that slumped here and there, and what was thrown out, in rays
export function relief(b, x, z) {
  const X = x - b.x,
    Z = z - b.z,
    d = hypot(X, Z)
  if (d >= b.out) return 0
  const a = Math.atan2(X, Z),
    q =
      d /
      b.r /
      (1 + 0.075 * rough(sin(a) * 1.5 + b.k, cos(a) * 1.5) + 0.035 * rough(sin(a) * 5 + b.k, cos(a) * 5)),
    n = rough(x * 0.55, z * 0.55),
    e = (b.out / b.r - q) / (b.out / b.r - 1)
  if (q < 1)
    return (
      b.r *
      (-0.3 +
        0.47 * ease(0.2, 1.02, q) +
        0.03 * n * ease(1, 0.7, q) +
        0.035 * rough(a * 4.1 + b.k, q * 2.2) * ease(0.25, 0.6, q))
    )
  return (
    b.r *
    (0.168 - 0.02 * (1 - n) * ease(1.5, 1, q)) *
    max(0, e) ** 2.6 *
    (1 + 0.45 * rough(a * 5.5 + b.k, q * 0.7) * ease(1.05, 1.5, q))
  )
}
export function pits(scene, c, falls, u) {
  const made = scene.userData.land.geometry.userData.pits
  if (made) return dress(made, u) // the same land once more
  const land = scene.userData.land,
    shade = scene.userData.shade,
    g = land.geometry,
    A = g.attributes,
    P = A.position.array,
    I = g.index.array,
    B = bowls(c, falls),
    flat = hypot(SUN[0], SUN[2]),
    ux = SUN[0] / flat,
    uz = SUN[2] / flat,
    up = SUN[1] / flat
  const N = new Float32Array(P.length),
    mine = B.map(() => []),
    keep = [],
    lit = new Map()
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i],
      b = I[i + 1],
      d = I[i + 2],
      x = (P[a * 3] + P[b * 3] + P[d * 3]) / 3,
      z = (P[a * 3 + 2] + P[b * 3 + 2] + P[d * 3 + 2]) / 3,
      k = B.findIndex((q) => abs(q.x - x) < q.out + 8 && abs(q.z - z) < q.out + 8)
    if (k >= 0) {
      const e = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]],
        f = [P[d * 3] - P[a * 3], P[d * 3 + 1] - P[a * 3 + 1], P[d * 3 + 2] - P[a * 3 + 2]],
        n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
      for (const v of [a, b, d]) for (let q = 0; q < 3; q++) N[v * 3 + q] += n[q]
      if (
        [a, b, d].some((v) => hypot(P[v * 3] - B[k].x, P[v * 3 + 2] - B[k].z) < B[k].out + 0.8) ||
        hypot(x - B[k].x, z - B[k].z) < B[k].out + 1.6
      ) {
        mine[k].push(a, b, d)
        continue
      }
    }
    keep.push(a, b, d)
  }
  const pos = [],
    uv = [],
    frost = [],
    col = [],
    pit = [],
    ix = [],
    light = (n, s) => {
      const e = 0.035 + 0.075 * abs(n[1]),
        k = max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) * s
      return [e * 0.74 + 3.85 * k, e * 0.98 + 3.3 * k, e * 1.52 + 2.6 * k]
    },
    unit = (n) => {
      const l = 1 / (hypot(...n) || 1)
      return n.map((v) => v * l)
    }
  const sun = (v) => {
    if (!lit.has(v)) lit.set(v, shade(P[v * 3], P[v * 3 + 1] + 0.21, P[v * 3 + 2]))
    return lit.get(v)
  }
  B.forEach((b, k) => {
    const L = mine[k],
      own = new Map(),
      seed = random(300 + k * 17),
      spots = []
    // The ground as it was
    for (const v of L) {
      if (!own.has(v)) {
        own.set(v, pos.length / 3)
        for (let q = 0; q < 3; q++) {
          pos.push(P[v * 3 + q])
          col.push(A.color.array[v * 3 + q])
        }
        for (let q = 0; q < 2; q++) {
          uv.push(A.uv.array[v * 2 + q])
          frost.push(A.frost.array[v * 2 + q])
        }
        pit.push(b.t, 0, -1)
      }
      ix.push(own.get(v))
    }
    // and as it is afterwards: every triangle in small ones, lifted and sunk. At its edge nothing is changed, so no seam can be seen
    const at = new Map(),
      point = (a, e, d, i, j) => {
        const m = j / FINE,
          l = i / FINE,
          h = 1 - l - m,
          mix = (o, n, q) => o[a * n + q] * h + o[e * n + q] * l + o[d * n + q] * m,
          x = mix(P, 3, 0),
          z = mix(P, 3, 2),
          key = Math.round((x - b.x) * 50 + 4000) * 10000 + Math.round((z - b.z) * 50 + 4000)
        if (at.has(key)) return at.get(key)
        const y = mix(P, 3, 1),
          n0 = unit([mix(N, 3, 0), mix(N, 3, 1), mix(N, 3, 2)]),
          H = relief(b, x, z),
          s0 = sun(a) * h + sun(e) * l + sun(d) * m,
          D = 0.22,
          gx = (relief(b, x + D, z) - relief(b, x - D, z)) / 2 / D,
          gz = (relief(b, x, z + D) - relief(b, x, z - D)) / 2 / D
        const n1 = unit([n0[0] - gx * n0[1], n0[1], n0[2] - gz * n0[1]])
        let open = 1
        const tilt = -(n0[0] * ux + n0[2] * uz) / n0[1]
        for (let i = 0, w = 0.35; i < 18 && w < b.out * 2; i++, w *= 1.24) {
          const over = relief(b, x + ux * w, z + uz * w) - H - (up - tilt) * w - 0.03
          if (over > 0) open = min(open, 1 - over / (0.1 + w * 0.045))
          if (open <= 0) {
            open = 0
            break
          }
        }
        const was = light(n0, s0),
          is = light(n1, s0 * open),
          dist = hypot(x - b.x, z - b.z) / b.r,
          ang = Math.atan2(x - b.x, z - b.z),
          r = pos.length / 3
        pos.push(x, y + H, z)
        uv.push(mix(A.uv.array, 2, 0), mix(A.uv.array, 2, 1))
        for (let q = 0; q < 3; q++) col.push(max(0.01, mix(A.color.array, 3, q) + is[q] - was[q]))
        // Under the dust the crust is ice: bare on the wall and the crest, thrown out in rays, and in the floor the dust slid back over it
        const old = mix(A.frost.array, 2, 0),
          ray = max(0, rough(ang * 3.2 + b.k, 1) * 1.5 + 0.25) * ease(b.out / b.r, 1, dist),
          ice =
            ease(0.18, 0.48, dist) *
              (1 - ease(0.95, 1.12, dist)) *
              (0.5 + 0.42 * rough(ang * 7 + b.k, dist * 1.4)) +
            ease(0.85, 1.05, dist) * 0.62 * ray
        frost.push(
          old < 0 ? old : max(old, ice * ease(b.out / b.r, b.out / b.r - 0.25, dist)),
          mix(A.frost.array, 2, 1)
        )
        pit.push(b.t, H, ease(0.62, 0.12, dist) * (0.55 + 0.45 * rough(x * 1.3, z * 1.3)))
        at.set(key, r)
        if (dist > 0.9 && dist < 1.7) spots.push([x, y + H, z, n1, s0 * open])
        return r
      }
    for (let t = 0; t < L.length; t += 3)
      for (let i = 0; i < FINE; i++)
        for (let j = 0; j < FINE - i; j++) {
          const p = (i, j) => point(L[t], L[t + 1], L[t + 2], i, j)
          ix.push(p(i, j), p(i + 1, j), p(i, j + 1))
          if (i + j < FINE - 1) ix.push(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1))
        }
    // Lumps that fell back close by, half in the ground, turned at random. One in three is ice
    const ball = new T.IcosahedronGeometry(1, 1).attributes.position.array
    for (let q = 0; q < (b.t < 0 ? 22 : 9) && spots.length; q++) {
      const [x, y, z, , s] = spots[Math.floor(seed() * spots.length)],
        size = b.r * (0.035 + 0.1 * seed() ** 2.2),
        turn = seed() * TAU,
        sx = 1.1 + 0.5 * seed(),
        sy = 0.6 + 0.3 * seed(),
        k = seed() * 50,
        icy = seed() < 0.34 ? 0.75 : 0,
        base = pos.length / 3,
        seen = new Map()
      for (let i = 0; i < ball.length; i += 3) {
        const X = ball[i],
          Y = ball[i + 1],
          Z = ball[i + 2],
          key = Math.round(X * 99) * 1e6 + Math.round(Y * 99) * 1e3 + Math.round(Z * 99)
        if (!seen.has(key)) {
          const w = size * (1 + 0.42 * rough(X * 1.7 + k, Z * 1.7 + Y * 2.3)),
            vx = (X * cos(turn) - Z * sin(turn)) * sx,
            vz = (X * sin(turn) + Z * cos(turn)) * sx,
            n = unit([vx / sx / sx, Y / sy, vz / sx / sx]),
            px = x + vx * w,
            py = y + Y * sy * w + size * 0.18,
            pz = z + vz * w
          seen.set(key, pos.length / 3)
          pos.push(px, py, pz)
          uv.push((px + Y * size) / 14, (pz + Y * size * 0.6) / 14)
          col.push(...light(n, s))
          frost.push(icy, 0)
          pit.push(b.t, size * 1.4, 0)
        }
        ix.push(seen.get(key))
      }
    }
  })
  g.setIndex(keep)
  const o = new T.BufferGeometry()
  for (const [n, a, k] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['frost', frost, 2],
    ['color', col, 3],
    ['pit', pit, 3],
  ])
    o.setAttribute(n, new T.Float32BufferAttribute(a, k))
  o.setIndex(ix)
  g.userData.pits = o
  return dress(o, u)
}
function dress(o, u) {
  // The land's own paint. New in it: which of the two is there now, the blow that opens it in a third of a second, and its floor that glows and goes dark
  const base = surfaceMaterial(3, 'ground'),
    m = base.clone()
  m.name = 'pits3'
  m.customProgramCacheKey = () => 'dustlandpits'
  m.onBeforeCompile = (s) => {
    base.onBeforeCompile(s)
    Object.assign(s.uniforms, { t: u.t, age: u.age })
    s.vertexShader =
      'uniform float t,age;attribute vec3 pit;varying float vGlow;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `float since=pit.x<0.?age:t-pit.x;transformed.y-=pit.y*(1.-smoothstep(0.,.32,since));vGlow=max(0.,pit.z)*exp(-max(0.,since)*.62);
    #include <project_vertex>
    if((since<0.)!=(pit.z<-.5))gl_Position=vec4(2.,2.,2.,1.);`
      )
    s.fragmentShader =
      'varying float vGlow;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float ember=vGlow*clamp(.35+texture2D(map,vMapUv).g*3.6,0.,1.5);outgoingLight+=ember*vec3(.62,.085,.012)+ember*ember*vec3(1.1,.52,.14);
    #include <opaque_fragment>`
      )
  }
  const mesh = new T.Mesh(o, m)
  mesh.name = 'pits'
  mesh.renderOrder = 1
  return mesh
}
