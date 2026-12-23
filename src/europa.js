// Europa's race scenery: sheared ice cliffs, tilted chaos rafts, scree, double ridges and a faulted skyline.
// One mesh, one 256 px texture. Light, depth and snow are baked into the vertices, and the texture adds
// fracture relief, deep cracks and rust bands. Built by ice.js for course 1 only.
//   europa(env,taken)      env from ice.js, taken = landmarkSites(course)
import * as T from 'three'
import { iceLight } from './ice-light.js'
import { crossed } from './routes-look.js'
import { random, clamp, lerp, finishBuild, TAU } from './mesh.js'
import { crevasse, gapShape } from './clefts.js'
const { sin, cos, abs, min, max, floor, sqrt } = Math,
  hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z)
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const SUN = [-0.745, 0.459, 0.484],
  ROAD = 17.6 // nothing solid closer to the centre line than ROAD

// R relief under light from the upper left, G open cracks, B long bedding streaks. Tiles in both directions.
function fractures(seed) {
  const N = 256,
    A = N * N,
    rand = random(seed),
    R2 = (a, b) => a + (b - a) * rand()
  const noise = (fx, fy) => {
    // periodic value noise, fx by fy cells per tile
    const g = Float32Array.from({ length: fx * fy }, () => rand() - 0.5),
      out = new Float32Array(A),
      row = new Float32Array((fy + 1) * N)
    for (let j = 0; j <= fy; j++)
      for (let x = 0; x < N; x++) {
        const q = (x * fx) / N,
          i = floor(q),
          t = q - i,
          k = (j % fy) * fx
        row[j * N + x] = lerp(g[k + i], g[k + ((i + 1) % fx)], t * t * (3 - 2 * t))
      }
    for (let y = 0; y < N; y++) {
      const q = (y * fy) / N,
        j = floor(q),
        t = q - j,
        k = t * t * (3 - 2 * t)
      for (let x = 0; x < N; x++) out[y * N + x] = lerp(row[j * N + x], row[j * N + N + x], k)
    }
    return out
  }
  const h = new Float32Array(A),
    crack = new Float32Array(A),
    bed = new Float32Array(A)
  const p1 = noise(5, 4),
    p2 = noise(13, 11),
    q1 = noise(4, 5),
    q2 = noise(11, 13),
    fine = noise(64, 64),
    mid = noise(30, 26),
    b1 = noise(2, 17),
    b2 = noise(3, 41)
  // Two sizes of tilted fracture facet, taller than wide.
  const nets = [
    [4, 3, 9, 1],
    [11, 8, 4, 0.5],
  ].map(([nx, ny, bend, k]) => ({
    nx,
    ny,
    bend,
    k,
    p: Float32Array.from({ length: nx * ny * 5 }, (_, i) => rand() - (i % 5 === 2 || i % 5 === 3 ? 0.5 : 0)),
  }))
  const facets = ({ nx, ny, bend, k, p }, s) => {
    // s: pixels per sample
    for (let y = 0; y < N; y += s)
      for (let x = 0; x < N; x += s) {
        const i = y * N + x,
          u = ((x + (p1[i] + p2[i] * 0.45) * bend * 2 + N) * nx) / N,
          v = ((y + (q1[i] + q2[i] * 0.45) * bend * 2 + N) * ny) / N,
          iu = floor(u),
          iv = floor(v)
        let d1 = 9,
          d2 = 9,
          c = 0,
          cu = 0,
          cv = 0
        for (let b = -1; b < 2; b++) {
          const row = ((iv + b + ny) % ny) * nx
          for (let a = -1; a < 2; a++) {
            const q = (((iu + a + nx) % nx) + row) * 5,
              du = u - iu - a - p[q],
              dv = v - iv - b - p[q + 1],
              d = du * du + dv * dv
            if (d < d1) {
              d2 = d1
              d1 = d
              c = q
              cu = du
              cv = dv
            } else if (d < d2) d2 = d
          }
        }
        h[i] +=
          k *
          (p[c + 4] * 10 +
            cu * p[c + 2] * 34 +
            cv * p[c + 3] * 18 +
            min(((sqrt(d2) - sqrt(d1)) * N) / nx, 2) * 0.7)
      }
    if (s > 1)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++)
          if (x & 1 || y & 1) {
            const x0 = x & 254,
              y0 = y & 254,
              x1 = (x0 + (x & 1) * 2) & 255,
              y1 = (y0 + (y & 1) * 2) & 255
            h[y * N + x] = (h[y0 * N + x0] + h[y0 * N + x1] + h[y1 * N + x0] + h[y1 * N + x1]) * 0.25
          }
  }
  facets(nets[0], 2)
  facets(nets[1], 1)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        wx = p1[i] + p2[i] * 0.45,
        wy = q1[i] + q2[i] * 0.45
      bed[i] = clamp(
        0.5 +
          b1[i] * 0.85 +
          b2[((y + floor(wy * 6)) & 255) * N + ((x + floor(wx * 20)) & 255)] * 0.6 +
          wx * 0.25
      )
      h[i] += wx * 2.4 + fine[i] * 1.6 + mid[i] * 1.8 + bed[i] * 2.6
    }
  // Long straight fractures in two directions, broken into steps, and short hairlines beside them.
  for (let k = 0; k < 58; k++) {
    const long = k < 13,
      dir = rand() < 0.62 ? R2(-0.3, 0.12) : R2(0.75, 1.15),
      len = long ? R2(90, 230) : R2(12, 60),
      w = long ? R2(0.9, 1.9) : 0.7,
      f = long ? 1 : R2(0.35, 0.8)
    let x = rand() * N,
      y = rand() * N,
      a = dir
    for (let t = 0; t < len; t++) {
      if (rand() < 0.05) {
        a = dir + R2(-0.35, 0.35)
        if (long && rand() < 0.4) x += R2(-5, 5)
      }
      x += sin(a)
      y += cos(a)
      const q = w * (1 - t / len) * (0.6 + 0.8 * rand()),
        r = Math.ceil(q + 1)
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          const m = ((floor(y) + j) & 255) * N + ((floor(x) + i) & 255)
          crack[m] = max(crack[m], f * clamp(q + 0.6 - hypot(floor(x) + i - x, floor(y) + j - y)))
        }
    }
  }
  const px = new Uint8Array(A * 4)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        X = y * N,
        at = h[i],
        l = h[X + ((x - 1) & 255)],
        r = h[X + ((x + 1) & 255)],
        u = h[((y - 1) & 255) * N + x],
        d = h[((y + 1) & 255) * N + x]
      const slope = (r - l) * 0.55 + (u - d) * 0.62,
        cave =
          (h[X + ((x + 4) & 255)] +
            h[X + ((x - 4) & 255)] +
            h[((y + 4) & 255) * N + x] +
            h[((y - 4) & 255) * N + x]) *
            0.25 -
          at
      px[i * 4] = 255 * clamp(0.55 + slope * 0.105 - cave * 0.06 - crack[i] * 0.12)
      px[i * 4 + 1] = 255 * crack[i]
      px[i * 4 + 2] = 255 * bed[i]
      px[i * 4 + 3] = 255
    }
  const map = new T.DataTexture(px, N, N)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Shade and sun colours of clear old ice (tone 0) and white bubbly ice (tone 1), and of snow.
const [shadeLo, shadeHi, sunLo, sunHi, snowShade, snowSun] = [
  0x04558f, 0x40abd2, 0x2fbfe8, 0xe2f8fb, 0x7cc3e0, 0xf8fbfa,
].map((c) => {
  const q = new T.Color(c)
  return [q.r, q.g, q.b]
})
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

class Ice {
  constructor(room = 136000) {
    this.n = this.m = 0
    this.xyz = new Float32Array(room * 3)
    this.rgb = new Float32Array(room * 3)
    this.uv = new Float32Array(room * 2)
    this.kind = new Float32Array(room * 3)
    this.index = new Uint32Array(room * 2)
  }
  // Vertices [x,y,z,u,v,light,stain,rim], counter-clockwise from outside. stain: 0-1 salt bands, above 1 rusty
  // cracks. rim: metres below a snowy edge. bare: 1 no snow on this face, -1 all snow.
  face(list, tone, bare = 0) {
    const [a, b, c] = list,
      x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      u = c[0] - a[0],
      v = c[1] - a[1],
      w = c[2] - a[2]
    let nx = y * w - z * v,
      ny = z * u - x * w,
      nz = x * v - y * u
    const q = hypot(nx, ny, nz)
    if (q < 0.02 || this.n > this.uv.length / 2 - 4) return
    nx /= q
    ny /= q
    nz /= q
    if (this.ban?.((a[0] + c[0]) / 2, (a[2] + c[2]) / 2)) return
    const lit = max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]),
      snow = bare < 0 ? 1 : smooth(0.42, 0.68, ny) * (1 - bare),
      i = this.n
    const ice = mix3(mix3(shadeLo, shadeHi, tone), mix3(sunLo, sunHi, tone), clamp(lit * 1.5)),
      top = mix3(snowShade, snowSun, clamp(lit * 1.7 + 0.2))
    const c3 = mix3(ice, top, snow),
      k = ny < -0.2 ? 0.6 : 1
    for (const p of list) {
      const e = p[5] * k
      // Light that fails to reach a crevice turns blue before it turns black.
      const j = this.n++,
        o = j * 3,
        { xyz, rgb, uv, kind } = this
      xyz[o] = p[0]
      xyz[o + 1] = p[1]
      xyz[o + 2] = p[2]
      uv[j * 2] = p[3] / 15
      uv[j * 2 + 1] = p[4] / 15
      rgb[o] = c3[0] * e * e
      rgb[o + 1] = c3[1] * e * (0.25 + 0.75 * e)
      rgb[o + 2] = c3[2] * (0.22 + 0.78 * e) * min(1, 0.4 + e)
      kind[o] = snow
      kind[o + 1] = p[6] ?? 0
      kind[o + 2] = p[7] ?? 9
    }
    const x3 = this.index
    for (let k = 2; k < list.length; k++) {
      x3[this.m++] = i
      x3[this.m++] = i + k - 1
      x3[this.m++] = i + k
    }
  }
  // A broken slab. foot: outline in plan, lo and hi(x,z): its bottom and top, cuts: heights where the face
  // steps, step: how far. put() moves a finished vertex, so the bedding tilts with the slab.
  slab({
    foot,
    lo,
    hi,
    cuts,
    step,
    tone,
    rand,
    put,
    skip = 0,
    side = 0,
    taper = 0.05,
    shade = () => 1,
    stain = () => 0,
    bare = 0,
    edge = 0,
    crust = 0,
  }) {
    let area = 0
    const n = foot.length
    foot.forEach(([x, z], i) => {
      const q = foot[(i + 1) % n]
      area += x * q[1] - q[0] * z
    })
    if (area > 0) {
      foot = foot.slice().reverse()
      const turn = (m) => {
        let q = 0
        for (let i = 0; i < n; i++) if ((m >> i) & 1) q |= 1 << ((n - 2 - i + n) % n)
        return q
      }
      skip = turn(skip)
      side = turn(side)
    }
    let cx = 0,
      cz = 0
    for (const [x, z] of foot) {
      cx += x / n
      cz += z / n
    }
    const top = foot.map(([x, z]) => hi(x, z)),
      floor0 = foot.map(([x, z]) => lo(x, z)),
      high = max(...top),
      low = max(...floor0)
    const beds = cuts.filter((y) => y > low + 0.8 && y < high - 0.8),
      run = [0]
    foot.forEach(([x, z], i) => {
      const q = foot[(i + 1) % n]
      run.push(run[i] + hypot(q[0] - x, q[1] - z))
    })
    const V = (x, y, z, u, rim, deep) => {
      const p = put(x, y, z)
      return [
        p[0],
        p[1],
        p[2],
        u,
        y,
        shade(y, p) * (deep ? lerp(0.27, 1, smooth(0.12, 1, y / high)) : 1),
        stain(y, p),
        rim,
      ]
    }
    const size = run[n] / n,
      at = (k, i) => {
        // outline of bed k
        const [x, z] = foot[i],
          s = 1 - taper * k - (k ? (step * shift[k][i]) / size : 0)
        return [cx + (x - cx) * s, cz + (z - cz) * s]
      }
    const shift = [...beds, 0].map(() => {
      const a = rand() * rand() * 1.5
      return foot.map(() => a * (0.35 + rand() * 1.3) - 0.18)
    })
    shift[0] ??= foot.map(() => 0)
    for (let k = 1; k < shift.length; k++)
      shift[k] = shift[k].map((v, i) => max(0, v * 0.75 + shift[k - 1][i] * (k > 1 ? 0.8 : 0))) // beds step back, and hardly ever jut out
    const held = beds.map(() => rand() < 0.2)
    for (let k = 0; k <= beds.length; k++) {
      const y1 = beds[k] ?? 1e9,
        y0 = k ? beds[k - 1] : -1e9,
        t = clamp(tone(k)),
        seg = []
      for (let i = 0; i < n; i++) {
        const [x, z] = at(k, i)
        seg.push([x, z, min(top[i], max(floor0[i], y0)), min(y1, top[i])])
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          a = seg[i],
          b = seg[j]
        if (!((skip >> i) & 1) && (a[3] > a[2] + 0.02 || b[3] > b[2] + 0.02)) {
          const g = (side >> i) & 1,
            e = k < beds.length && a[3] === y1 && b[3] === y1 ? edge + (held[k] ? 0.55 : 9) : edge,
            p = V(a[0], a[2], a[1], run[i], a[3] - a[2] + e, g),
            q = V(b[0], b[2], b[1], run[i + 1], b[3] - b[2] + e, g),
            r = V(b[0], b[3], b[1], run[i + 1], e, g),
            s = V(a[0], a[3], a[1], run[i], e, g)
          if (b[3] < b[2] + 0.02) this.face([p, q, s], t, bare)
          else if (a[3] < a[2] + 0.02) this.face([p, q, r], t, bare)
          else this.face([p, q, r, s], t, bare)
        }
        if (k < beds.length && top[i] > y1 && top[j] > y1 && !((skip >> i) & 1)) {
          const c = at(k + 1, i),
            d = at(k + 1, j)
          this.face(
            [
              V(a[0], y1, a[1], run[i]),
              V(b[0], y1, b[1], run[i + 1]),
              V(d[0], y1, d[1], run[i + 1]),
              V(c[0], y1, c[1], run[i]),
            ],
            t,
            bare
          )
        }
      }
    }
    // The broken top. The highest corner fans out, so an uneven top splits into sharp facets.
    const k = beds.length,
      h = top.indexOf(high),
      P = foot.map((_, i) => {
        const [x, z] = at(k, i),
          p = put(x, top[i], z)
        return [p[0], p[1], p[2], x, z, 1.04, crust]
      })
    for (let i = 1; i < n - 1; i++)
      this.face([P[h], P[(h + i) % n], P[(h + i + 1) % n]], clamp(tone(k) + 0.2), bare)
  }
  finish(scene, seed) {
    const g = new T.BufferGeometry()
    for (const [name, data, n] of [
      ['position', this.xyz, 3],
      ['color', this.rgb, 3],
      ['uv', this.uv, 2],
      ['kind', this.kind, 3],
    ])
      g.setAttribute(name, new T.BufferAttribute(data.slice(0, this.n * n), n))
    g.setIndex(new T.BufferAttribute(this.index.slice(0, this.m), 1))
    const m = new T.MeshBasicMaterial({ map: fractures(seed), vertexColors: true, side: T.DoubleSide })
    m.onBeforeCompile = (s) => {
      s.vertexShader =
        'attribute vec3 kind;varying vec3 vKind;\n' +
        s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvKind=kind;')
      s.fragmentShader =
        'varying vec3 vKind;\n' +
        s.fragmentShader.replace('#include <map_fragment>', '').replace(
          '#include <color_fragment>',
          `
        vec3 a=texture2D(map,vMapUv).rgb,b=texture2D(map,vMapUv*3.13+.37).rgb,w=texture2D(map,vMapUv*.31+.11).rgb;
        // Snow lies on ledges and hangs over broken edges in ragged tongues.
        float hang=texture2D(map,vMapUv*vec2(1.7,.23)+.6).b*2.6-.7+a.r*.8;
        float snow=max(vKind.x,.9*smoothstep(-.12,.3,hang-vKind.z)),face=1.-snow;
        vec3 c=mix(vColor,vec3(dot(vColor,vec3(.25,.35,.4)))*vec3(1.2,1.5,1.66)+vec3(.05,.1,.14),snow*(1.-vKind.x));
        // Bedding: layers of clear blue between layers of white, bubbly ice.
        float bed=smoothstep(.28,.72,a.b*.6+w.b*.4);
        c*=mix(vec3(1.),mix(vec3(.74,.9,.99),vec3(1.06,1.07,1.03),bed),face);
        float pack=.74+.2*w.r+.17*b.b+.16*(texture2D(map,vMapUv*vec2(5.3,2.1)).r-.5)*2.;
        float still=smoothstep(120.,330.,vFogDepth);
        c*=mix(mix(pack,(.3+.95*a.r)*(.5+.9*b.r),face),.93,still*.7)*mix(vec3(.9,.985,1.02),vec3(1.),face);
        // Cracks look into deep ice.
        float open=(a.g*.9+b.g*.3*a.r)*face*(1.-.75*still);
        c=mix(c,vec3(.001,.062,.24)*(.5+1.1*dot(c,vec3(.4))),min(.92,open));
        // Light passes through the thin upper edges.
        float thin=1.-smoothstep(0.,6.,vKind.z);c+=vec3(.015,.115,.125)*face*thin*thin*(.4+a.r);
        // Salts from below the crust stain the lowest beds in thin bands, and the cracks of the old surface.
        float bands=smoothstep(.6,.66,texture2D(map,vMapUv*vec2(.29,1.27)+.2).b*.85+b.b*.15)*smoothstep(.3,.6,w.g*.4+w.r)*face*min(1.,vKind.y*1.5);
        bands=max(bands,.8*face*smoothstep(.5,.95,vKind.y)*smoothstep(.3,.62,w.b*.55+b.r*.45));
        float veins=max(0.,vKind.y-1.)*max(smoothstep(.12,.6,texture2D(map,vMapUv*.83).g),.75*smoothstep(.6,.76,w.b*.7+a.b*.3));
        c=mix(c,vec3(.4,.19,.07)*(.3+1.*dot(c,vec3(.33))),max(bands*.85,veins*.72)*(1.-.75*still));
        // Distant ice is pale and quiet.
        float far=smoothstep(130.,370.,vFogDepth);
        c=mix(c,mix(vec3(dot(c,vec3(.3,.4,.3))),vec3(.27,.53,.78),.6),far*.58);
        diffuseColor.rgb*=min(c,vec3(.97));`
        )
    }
    const mesh = new T.Mesh(g, m)
    mesh.name = 'Europa ice'
    scene.add(mesh)
    return g
  }
}

export const europa = (env, taken) => finishBuild(europaOf(env, taken))
export function* europaOf(env, taken) {
  const { course, ground, scene } = env,
    ice = new Ice(),
    rand = random(60117),
    R = (a, b) => a + (b - a) * rand()
  // Distance to the road, looked up on an 8 m grid. Only points close to the limit need the exact value.
  const cells = new Map(),
    line = Float32Array.from(course.nodes.flatMap((n) => [n.x, n.z])),
    slack = 5.7 + course.size / 2,
    road = (x, z, r) => {
      const i = Math.round(x / 8),
        j = Math.round(z / 8),
        k = i * 4096 + j
      let d = cells.get(k)
      if (d === undefined) {
        d = 1e9
        for (let q = 0; q < line.length; q += 2) {
          const u = line[q] - i * 8,
            v = line[q + 1] - j * 8
          d = min(d, u * u + v * v)
        }
        cells.set(k, (d = sqrt(d)))
      }
      return d > r + slack || (d > r - slack && course.project(x, z).d > r)
    }
  const vacant = (x, z, r) => !taken.some((q) => hypot(q.x - x, q.z - z) < q.r + 2 + r),
    lane = crossed(course),
    free = (x, z, r) => road(x, z, ROAD + r) && vacant(x, z, r) && !lane?.({ x, z }, r)
  const solids = [] // [x,z,r,group] of what already stands
  const empty = (x, z, r, g) =>
    !solids.some((q) => q[3] !== g && hypot(q[0] - x, q[1] - z) < 0.72 * (q[2] + r))

  // A cliff: up to three rows of slabs behind one another. Every slab has slid and tipped the same way, like
  // books on a shelf, so its beds, ledges and broken top slope with it.
  // (x,z) middle of its foot, a: direction it runs in, away: unit vector from the road into the cliff.
  function cliff(x, z, a, away, len, H, group, rows = 2, far = 0, big = far || 1) {
    const ux = sin(a),
      uz = -cos(a),
      s = ux * away[1] - uz * away[0] > 0 ? 1 : -1,
      vx = -uz * s,
      vz = ux * s
    const tip = (far ? R(0.24, 0.5) : R(0.14, 0.42)) * (rand() < 0.5 ? -1 : 1),
      back = R(0.02, 0.16),
      skew = R(-0.6, 0.6),
      salt = far ? 0 : rand() < 0.5 ? R(0.8, 1) : R(0.1, 0.4),
      phase = R(0, TAU)
    const thick = R(2.8, 5) * big,
      beds = [],
      tones = []
    for (let y = R(1.5, 3) * big; y < H * 1.6; y += thick * R(0.4, 1.8)) {
      beds.push(y)
      tones.push(rand() < 0.16 ? R(0.45, 0.7) : R(-0.1, 0.08))
    }
    tones.push(0)
    const bulk = (u) => 1 - 0.5 * abs((2 * u) / len) ** 3 + 0.16 * sin((u * 0.19) / big + phase)
    const base = ground(x, z),
      front = [],
      place = (u, v) => [x + ux * u + vx * v, z + uz * u + vz * v]
    const clear = (u, v, r) => {
      const o = place(u, v)
      return far || free(o[0], o[1], r)
    }
    const depth = [R(3.5, 6) * big, R(7, 11) * big, R(6, 10) * big]
    let v0 = 0
    for (let row = far ? 1 : 0; row < rows; row++) {
      const d = depth[row],
        v1 = v0 + d
      let u = -len / 2 + R(-3, 3) * big
      while (u < len / 2) {
        const thin = row < 2 && rand() < 0.22,
          w = (thin ? R(1.5, 3) : row ? R(4.5, 12.5) : R(2.6, 7.5)) * big,
          gap = R(0.1, 0.8) * big,
          um = u + w / 2,
          vm = (v0 + v1) / 2
        const tall = max(
            1.5,
            H * bulk(um) * [R(0.14, 0.62), R(0.58, 1.16), R(0.5, 0.98)][row] * (thin ? 0.85 : 1)
          ),
          f = R(-1.9, 1.5) * big,
          off = (v) => skew * (v - v0)
        u += w + gap
        if (row === 0 && rand() < 0.28) continue
        const foot = [[-w / 2 + off(v0 + f), v0 + f - vm]]
        if (!thin && (w > 6 * big || rand() < 0.8))
          foot.push([
            w * R(-0.32, 0.32) + off(v0 + f),
            v0 + f - vm - max(R(0.6, 2.7) * big, w * R(0.12, 0.24)),
          ])
        foot.push(
          [w / 2 + off(v0 + f), v0 + f - vm + R(-0.9, 1.7) * big],
          [(w / 2) * R(0.7, 1) + off(v1), d / 2 + R(-0.6, 0.6)],
          [(-w / 2) * R(0.7, 1) + off(v1), d / 2 + R(-0.6, 0.6)]
        )
        const t = tip + R(-0.09, 0.09),
          c = cos(t),
          q = sin(t),
          b = back + R(-0.05, 0.07)
        const put = (p, y, r) => {
          const U = p * c + y * q,
            Y = y * c - p * q,
            V = r + b * max(0, Y),
            o = place(um + U, vm + V)
          return [o[0], base + Y, o[1]]
        }
        const [mx, mz] = place(um, vm),
          r = hypot(w, d) / 2
        if (
          !clear(um, vm, 1) ||
          !foot.every(([p, r], i) => {
            const n = foot[(i + 1) % foot.length]
            return [0, tall].every((y) =>
              [
                [p, r],
                [(p + n[0]) / 2, (r + n[1]) / 2],
              ].every(([p, r]) => {
                const o = put(p, y, r)
                return far ? vacant(o[0], o[2], 6) : free(o[0], o[2], 2)
              })
            )
          }) ||
          !empty(mx, mz, r, group)
        )
          continue
        solids.push([mx, mz, r, group])
        // About half the tops follow the beds. The others snapped off across them.
        const snap = thin || rand() < (far ? 0.85 : 0.66),
          tu = snap ? R(0.35, 1.15) * (rand() < 0.7 ? Math.sign(tip) : -Math.sign(tip)) : R(-0.12, 0.12),
          tv = snap ? R(-0.7, 0.5) : R(-0.1, 0.2),
          rag = foot.map(() => R(-0.5, 0.5) * big),
          lim = tall * 0.42
        const hi = (p, r) =>
          max(
            1,
            tall + clamp(tu * p + tv * r, -lim, lim) + rag[foot.findIndex((o) => o[0] === p && o[1] === r)]
          )
        const lo = (p, r) => {
            const o = place(um + p, vm + r)
            return min(0, ground(o[0], o[1]) - base) - 1.4 * big - abs(p * q) * 1.3
          },
          own = R(-0.22, 0.34),
          shadow = row === 0 ? 0.7 : 0.56
        ice.slab({
          foot,
          lo,
          hi,
          side: (1 << (foot.length - 3)) | (1 << (foot.length - 1)),
          cuts: thin ? beds.filter((_, i) => i % 2) : beds,
          step: R(0.4, 1.7) * big,
          rand,
          put,
          taper: far ? R(0.03, 0.1) : R(0.014, 0.055),
          tone: (k) => tones[k % tones.length] + own + 0.3,
          shade: (y) => lerp(shadow, 1, smooth(0, H * 0.6, y)),
          stain: (y) => salt * smooth(min(11, H * 0.5), 0.6, y),
        })
        if (row < 2) front.push([um, v0 + f, tall])
      }
      v0 = v1 + R(-0.6, 0.9) * big
    }
    if (far) return
    // Fallen blocks and drifted snow at the foot.
    const bank = Array.from({ length: Math.ceil(len / 5.5) + 1 }, (_, i, m = Math.ceil(len / 5.5)) => {
        const u = (i / m - 0.5) * len * 1.04,
          h = (i % m ? R(0.8, 3.4) : 0) * min(1, H / 16),
          toe = R(3.2, 6.4)
        return [
          [4, h + 0.4],
          [0.6, h],
          [-toe * 0.45, h * 0.33],
          [-toe, -0.9],
        ].map(([v, y], j) => {
          const p = place(u + R(-0.8, 0.8), v)
          return [
            p[0],
            ground(p[0], p[1]) + y,
            p[1],
            u,
            v * 1.3,
            [0.6, 0.82, 1, 1][j],
            0,
            0,
            free(p[0], p[1], j < 2 ? 2 : 0) && empty(p[0], p[1], 0, group),
          ]
        })
      }),
      stands = (i) => bank[i]?.every((p) => p[8])
    // A bank that has to stop short of the road or a building runs out into the ground.
    bank.forEach((line, i) => {
      if (!stands(i - 1) || !stands(i + 1)) for (const p of line) p[1] = ground(p[0], p[2]) - 0.9
    })
    for (let i = 1; i < bank.length; i++)
      if (stands(i) && stands(i - 1))
        for (let j = 0; j < 3; j++) {
          const q = [bank[i][j], bank[i][j + 1], bank[i - 1][j + 1], bank[i - 1][j]]
          ice.face(s > 0 ? q : q.reverse(), 0.8, -1)
        }
    for (const [u, v, t] of front)
      for (let n = min(4, floor(rand() * t * 0.2)); n > 0; n--) {
        const p = place(u + R(-5, 5), v - 1 - 7 * rand() ** 1.6)
        chunk(p[0], p[1], R(0.35, 0.7) + rand() ** 4 * 2.4, salt)
      }
  }
  // An angular fragment.
  function chunk(x, z, r, salt = 0) {
    if (!free(x, z, r * 1.2 + (r > 1 ? 1 : 0))) return
    const a = R(0, TAU),
      n = 4 + (rand() > 0.6 ? 1 : 0),
      foot = Array.from({ length: n }, (_, i) => {
        const q = a + ((i + R(-0.22, 0.22)) * TAU) / n,
          k = r * R(0.75, 1.2)
        return [sin(q) * k, cos(q) * k]
      })
    const h = r * R(0.7, 1.7),
      tx = R(-0.6, 0.6),
      tz = R(-0.6, 0.6),
      y = ground(x, z) - 0.21,
      t = rand()
    ice.slab({
      foot,
      lo: () => -r * 0.6,
      hi: (p, q) => h + tx * p + tz * q,
      cuts: [],
      step: 0,
      rand,
      put: (p, q, w) => [x + p + tx * q * 0.4, y + q, z + w + tz * q * 0.4],
      taper: 0,
      tone: () => t,
      shade: (q) => (q < 0 ? 0.55 : 0.95),
      stain: () => salt * 0.5,
    })
  }
  // A raft of crust, w by d, tipped about its low edge. dir: the way its high edge faces.
  function raft(x, z, w, d, thick, tilt, dir, group, salt = 0.7) {
    const c = cos(tilt),
      s = sin(tilt),
      fx = sin(dir),
      fz = cos(dir),
      n = 5 + floor(rand() * 2.4),
      a = R(0, TAU)
    const foot = Array.from({ length: n }, (_, i) => {
      const q = a + ((i + R(-0.3, 0.3)) * TAU) / n,
        k = R(0.8, 1.12)
      return [sin(q) * w * 0.5 * k, cos(q) * d * 0.5 * k]
    })
    const sink = d * 0.5 * s - thick * 0.4 + R(0.1, 0.5),
      base = ground(x, z) - 0.2
    // Local x across, y out of the raft, z towards the raised edge.
    const put = (p, q, r) => {
      const f = r * c - q * s,
        y = q * c + r * s + sink * (tilt > 0.25 ? 0.62 : 0.4)
      return [x + fz * p + fx * f, base + y, z - fx * p + fz * f]
    }
    const mids = foot.flatMap(([p, q], i) => {
      const n = foot[(i + 1) % foot.length]
      return [
        [p, q],
        [(p + n[0]) / 2, (q + n[1]) / 2],
        [p * 0.5, q * 0.5],
      ]
    })
    if (
      !free(x, z, 1) ||
      !mids.every(([p, q]) =>
        [0, thick].every((y) => {
          const o = put(p, y, q)
          return free(o[0], o[2], 1.9)
        })
      ) ||
      !empty(x, z, min(w, d) * 0.4, group)
    )
      return false
    solids.push([x, z, min(w, d) * 0.5, group])
    const own = R(0.1, 0.7),
      rag = foot.map(() => R(-0.25, 0.12))
    ice.slab({
      foot,
      lo: () => -thick * 0.55,
      hi: (p, q) => thick + rag[foot.findIndex((o) => o[0] === p && o[1] === q)],
      cuts: thick > 1.7 ? [thick * R(0.15, 0.6)] : [],
      step: R(0.4, 1),
      rand,
      put,
      taper: 0.02,
      tone: (k) => (k ? 0.85 : own),
      shade: (q, p) => clamp(0.5 + (p[1] - ground(p[0], p[2])) * 0.16, 0.5, 1),
      crust: 1 + salt * R(0.4, 1),
      stain: (q, p) => salt * smooth(5, 0.4, p[1] - ground(p[0], p[2])),
    })
    return true
  }
  // Rafts shoved over one another, all tipped about the same way.
  function jam(x, z, r, group) {
    const dir = R(0, TAU),
      n = 3 + floor(rand() * 4),
      salt = R(0.3, 1)
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * R(0.5, 0.8) * r * 0.62,
        side = R(-0.4, 0.4) * r,
        w = r * R(0.55, 1.15),
        d = r * R(0.6, 1.1)
      raft(
        x + sin(dir) * t + cos(dir) * side,
        z + cos(dir) * t - sin(dir) * side,
        w,
        d,
        R(1.1, 2.9),
        R(0.22, 0.75) * (rand() < 0.2 ? 1.4 : 1),
        dir + R(-0.35, 0.35),
        group,
        salt
      )
    }
    for (let i = 0; i < n * 2; i++) {
      const a = R(0, TAU),
        q = r * R(0.5, 1.25)
      chunk(x + sin(a) * q, z + cos(a) * q, R(0.3, 1.1), salt)
    }
  }
  // Double ridge: two broken crests with a stained trough between them, running across the plain.
  function ridge(x, z, a, len, w, h) {
    const prof = [
      [-1, -0.35, 0.85, 0.3],
      [-0.7, 0.2, 0.9, 1.7],
      [-0.5, 0.42, 0.95, 1.2],
      [-0.4, 0.95, 1, 0.2],
      [-0.26, 0.9, 0.95, 0.2],
      [-0.16, 0.4, 0.62, 1.6],
      [0, 0.22, 0.5, 2.1],
      [0.17, 0.42, 0.62, 1.6],
      [0.28, 0.86, 0.95, 0.2],
      [0.4, 1, 1, 0.2],
      [0.52, 0.45, 0.95, 1.2],
      [0.72, 0.18, 0.9, 1.7],
      [1, -0.35, 0.85, 0.3],
    ]
    const n = Math.ceil(len / 5),
      p1 = R(0, TAU),
      p2 = R(0, TAU)
    let last = null,
      l = 1,
      r = 1,
      shift = 0
    for (let i = 0; i <= n; i++) {
      if (rand() < 0.24) {
        l = R(0.55, 1.25)
        r = R(0.55, 1.25)
        shift = R(-0.8, 0.8)
      }
      const t = (i / n - 0.5) * len,
        sway = sin(t * 0.021 + p1) * 9 + sin(t * 0.06 + p2) * 2 + shift,
        k = smooth(0, 0.16, 0.5 - abs(i / n - 0.5)),
        ww = w * R(0.95, 1.05)
      const row = prof.map(([v, y, e, s], j) => {
        const q = sway + v * ww + R(-0.35, 0.35),
          X = x + sin(a) * t + cos(a) * q,
          Z = z - cos(a) * t + sin(a) * q
        return [
          X,
          ground(X, Z) - 0.25 + (y > 0 ? y * k * (j < 6 ? l : r) : y) * h * R(0.86, 1.14),
          Z,
          q * 2,
          t,
          e,
          s,
        ]
      })
      const ok = free(x + sin(a) * t + cos(a) * sway, z - cos(a) * t + sin(a) * sway, ww + 0.5)
      if (last && ok)
        for (let j = 0; j < prof.length - 1; j++)
          ice.face(
            [last[j], row[j], row[j + 1], last[j + 1]].reverse(),
            0.8,
            j === 2 || j === 9 || (j > 3 && j < 8) ? 0.7 : 0
          )
      last = ok ? row : null
    }
  }
  // Skyline: an unbroken double ridge around the whole horizon, with tilted fault blocks behind it that are
  // built like the cliffs but three times the size.
  function skyline() {
    const { x: cx, z: cz } = course.center,
      reach = (a) => {
        const u = sin(a),
          v = cos(a)
        let d = 0
        for (let i = 0; i < line.length; i += 2) d = max(d, (line[i] - cx) * u + (line[i + 1] - cz) * v)
        return max(292, d + 82)
      },
      n = 32,
      m = 196,
      ring = [],
      drift = Array(9).fill(0),
      jag = Array(9).fill(1)
    for (let i = 0; i < m; i++) {
      // Heights wander along the ridge and jump at faults, so the crest is torn but every slope runs on.
      const fault = rand() < 0.2
      for (let k = 0; k < 9; k++) {
        drift[k] = fault ? R(-5, 5) : clamp(drift[k] + R(-1.6, 1.6), -6, 6)
        jag[k] = k % 4 > 1 ? jag[k - 1] : fault ? R(0.62, 1.35) : clamp(jag[k] + R(-0.13, 0.13), 0.6, 1.4)
      }
      const a = (i * TAU) / m,
        u = sin(a),
        v = cos(a),
        end = (i < 8 ? i : min(8, m - i)) / 8,
        big = 11 + 5 * sin(a * 3 + 1) + 4 * sin(a * 7 + 2) + 3 * sin(a * 17),
        d = lerp(292, reach(a), 0.94) + 10 * sin(a * 5) + 6 * sin(a * 11)
      ring.push(
        [
          [0, -2, 1],
          [15, big * 0.36, 0.95],
          [17, big * 0.84, 0.9],
          [22, big * 0.95, 1],
          [29, big * 0.35, 0.6],
          [36, big * 0.6, 0.85],
          [38, big * 1.2, 0.95],
          [45, big * 1.42, 1],
          [74, big * 0.7, 1],
        ].map(([q, y, e], k) => {
          const o = d + q + drift[k] * end,
            x = cx + u * o,
            z = cz + v * o
          const near = min(...taken.map((t) => hypot(t.x - x, t.z - z) - t.r))
          return [
            x,
            ground(x, z) +
              (k ? y * lerp(1, jag[k], end) * smooth(-4, 22, near) - 1.5 * smooth(8, 0, near) : y),
            z,
            a * 300,
            y * 1.5 + q * 0.6,
            e,
            k === 4 || k === 1 ? 1.35 : k === 5 ? 0.9 : 0.2,
          ]
        })
      )
    }
    ring.forEach((row, i) => {
      const o = ring[(i + 1) % m]
      for (let k = 0; k < 8; k++)
        ice.face(
          [row[k], o[k], o[k + 1], row[k + 1]].reverse(),
          k === 1 || k === 5 ? 0.3 : 0.8,
          k === 1 || k === 5 ? 1 : k === 2 ? 0 : -1
        )
    })
    for (let i = 0; i < n; i++) {
      const a = ((i + R(-0.3, 0.3)) * TAU) / n,
        mass =
          clamp(0.45 + 0.33 * sin(a * 3 + 1) + 0.27 * sin(a * 7 + 2) + R(-0.2, 0.2)) *
          (1 - 0.95 * smooth(0.86, 0.97, sin(a) * J[0] + cos(a) * J[1])),
        d = reach(a) + 48 + R(-16, 34)
      cliff(
        cx + sin(a) * d,
        cz + cos(a) * d,
        a + TAU / 4 + R(-0.3, 0.3),
        [sin(a), cos(a)],
        R(50, 105),
        11 + mass * 42,
        1e4 + i,
        2,
        R(2.2, 3.1)
      )
    }
  }

  // Nothing may stand in the crevasse. Slabs there are dropped after they are drawn, so the rest of the scenery stays put.
  const gap = gapShape(course)
  if (gap && !env.title) ice.ban = (x, z) => gap.near(x, z, 3)
  const finish = () => {
    const geometry = ice.finish(scene, 9917)
    scene.userData.iceLight = iceLight(geometry, SUN, course.center, env.title)
  }
  if (env.title) {
    // Leave a saddle for the storm on Jupiter behind the starting platform.
    for (const [x, z, length, height] of [
      [-86, -141, 101, 29],
      [-8, -153, 68, 13],
      [62, -141, 69, 32],
      [-49, -77, 48, 17],
      [-16, -90, 26, 8],
      [8, -102, 27, 5],
      [41, -77, 24, 17],
    ]) {
      cliff(x, z, TAU / 4 + R(-0.13, 0.13), [0, -1], length, height, x, 2, 1.15)
    }
    env.sites.push([-23, 0, -79, 21], [23, 0, -63, 11], [-53, 0, -93, 24])
    finish()
    return
  }
  // Jupiter hangs low in this direction (view.js). Ice between it and a road that heads that way stays low.
  const J = [0.325, -0.945]
  const heads = []
  for (let s = 0; s < course.len; s += 12) {
    const p = course.at(s)
    if (sin(p.a) * J[0] - cos(p.a) * J[1] > 0.8) heads.push(p)
  }
  const vista = (x, z) =>
    heads.some((p) => {
      const u = x - p.x,
        v = z - p.z,
        d = hypot(u, v)
      return d > 30 && d < 260 && (u * J[0] + v * J[1]) / d > 0.965
    })
  // Hero cliffs stand straight ahead of a driver who is about to turn away, at the end of the longest views.
  const heroes = [],
    views = []
  for (let s = 0; s < course.len; s += 10) {
    const p = course.at(s),
      u = sin(p.a),
      v = -cos(p.a)
    for (let d = 70; d <= 150; d += 16) {
      const x = p.x + u * d,
        z = p.z + v * d
      if (vista(x, z)) continue
      let r = 0
      while (r < 34 && free(x, z, r + 3)) r += 3
      if (r >= 18) views.push([r + R(0, 6) - abs(d - 105) * 0.09, x, z, p.a, r])
    }
  }
  yield
  views.sort((a, b) => b[0] - a[0])
  let group = 0
  for (const [, x, z, a, r] of views) {
    if (heroes.length > 3 || heroes.some((q) => hypot(q[0] - x, q[1] - z) < 150)) continue
    const u = sin(a),
      v = -cos(a),
      g = ++group,
      H = [50, 43, 47, 38][heroes.length] + R(-2, 4)
    heroes.push([x, z])
    // Broken shoulders first, so the great slabs rise out of them.
    for (const k of [-1, 1]) {
      const o = r * R(0.75, 1),
        f = r * R(0.62, 0.8)
      cliff(
        x - u * f - v * k * o,
        z - v * f + u * k * o,
        a + TAU / 4 + k * R(0.15, 0.45),
        [u, v],
        r * R(0.9, 1.3),
        H * R(0.3, 0.5),
        g,
        2
      )
    }
    cliff(
      x - u * r * 0.42,
      z - v * r * 0.42,
      a + TAU / 4 + R(-0.15, 0.15),
      [u, v],
      r * 1.9,
      H,
      g,
      2,
      0,
      R(1.6, 2)
    )
    yield
  }
  // Canyon walls stand along the same parts of the lap as before, in shorter runs of uneven height.
  const wall = (f, side) => sin(5 * TAU * f + 0.65 * side) > -0.28
  for (const side of [-1, 1])
    for (let s = R(0, 14); s < course.len;) {
      const f = s / course.len,
        len = R(20, 44)
      if (!wall(f, side)) {
        s += 9
        continue
      }
      const p = course.at(s + len / 2),
        q = course.at(s + len / 2, side * (24 + rand() * rand() * 10)),
        mass = 0.5 + 0.5 * cos(16 * f + side)
      // No lone slabs: most of the run has to fit.
      let fits = 0
      for (let i = 0; i < 5; i++) {
        const o = (i - 2) * len * 0.2,
          x = q.x + sin(p.a) * o + side * cos(p.a) * 5,
          z = q.z - cos(p.a) * o + side * sin(p.a) * 5
        if (free(x, z, 3) && empty(x, z, 5, 0)) fits++
      }
      if (fits < 3) {
        s += 11
        continue
      }
      let H = 9 + mass * 21 + R(0, 9)
      if (rand() < 0.2) H = R(4, 7)
      if (vista(q.x, q.z)) H = min(H, R(4, 7))
      cliff(
        q.x,
        q.z,
        p.a + R(-0.24, 0.24),
        [side * cos(p.a), side * sin(p.a)],
        len,
        H,
        ++group,
        H > 22 ? 3 : 2
      )
      s += len * R(0.88, 1.1) + (rand() < 0.3 ? R(12, 30) : 0)
      yield
    }
  // Vents, as before. A few broken plates lie around each one.
  for (let i = 0; i < 22; i++) {
    const side = rand() > 0.5 ? 1 : -1,
      { x, z } = course.at((course.len * (i + rand() * 0.63)) / 22, side * R(22, 44))
    if (!free(x, z, 4) || !empty(x, z, 3, 0)) continue
    env.sites.push([x, ground(x, z), z, R(23, 60)])
    group++
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4 + R(0, 1),
        r = R(3, 5)
      raft(x + sin(a) * r, z + cos(a) * r, R(3, 5), R(3, 4.6), R(0.6, 1.2), R(0.3, 0.6), a + TAU / 2, group)
    }
  }
  for (let i = 0; i < 11; i++) {
    const p = course.at((course.len * (i + rand())) / 11, (rand() < 0.5 ? -1 : 1) * R(48, 110))
    ridge(p.x, p.z, p.a + R(-1.1, 1.1), R(80, 190), R(7, 12), R(2.6, 5.4))
  }
  for (let i = 0; i < 64; i++) {
    const p = course.at((course.len * (i + rand())) / 64, (rand() < 0.5 ? -1 : 1) * R(25, 64)),
      r = R(7, 15)
    if (free(p.x, p.z, 4) && empty(p.x, p.z, r * 0.6, 0)) jam(p.x, p.z, r, ++group)
  }
  yield
  skyline()
  ice.ban = null
  crevasse(ice, course)
  yield
  finish()
}
