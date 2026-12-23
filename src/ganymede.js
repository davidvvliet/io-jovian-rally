// Ganymede's race scenery: grooved terrain. The crust has been pulled apart and has broken into long parallel
// blocks that tipped over like dominoes. Each has a steep scarp of clean ice, a talus apron, a sharp crest and a
// long back slope that is either old and dark or young and bright. Cross faults cut the blocks into offset steps.
// One mesh, one 256 px texture. Built by ice.js for course 2 only.
//   ganymede(env,taken)      env from ice.js, taken = landmarkSites(course)
import * as T from 'three'
import { iceLight } from './ice-light.js'
import { random, clamp, lerp, TAU } from './mesh.js'
import { cleft } from './clefts.js'
const { sin, cos, abs, min, max, floor, round, ceil, sqrt, exp } = Math,
  hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z)
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const SUN = [-0.745, 0.459, 0.484],
  ROAD = 17.6 // nothing solid closer to the centre line than ROAD
const JOVE = [0.325, -0.945] // Jupiter hangs low in this direction (view.js)
const GLOW = [0.3, 0.36, -0.885] // its light, on the slopes that face away from the sun
const LOW = [0.32, -0.02, -0.947],
  SHINE = 1.22,
  SKY = 1.1,
  KEY = 0.95

// R relief under light from the upper left, G open joints, B dust. Everything is drawn out along v: gullies on a
// scarp, and, with u and v swapped, the fine grooves that run along a back slope. Tiles in both directions.
function flutes(seed) {
  const N = 256,
    A = N * N,
    rand = random(seed)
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
    joint = new Float32Array(A),
    dust = new Float32Array(A)
  const wide = noise(7, 2),
    mid = noise(17, 4),
    thin = noise(43, 9),
    fine = noise(97, 41),
    grit = noise(128, 128),
    bend = noise(5, 5),
    lump = noise(9, 12),
    d1 = noise(6, 5),
    d2 = noise(31, 7)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        j = y * N + ((x + round(bend[i] * 22)) & 255)
      // Sharp-edged buttresses between rounded chutes, broken by ledges
      const b = 1 - abs(mid[j]) * 3.4,
        ledge = floor((lump[i] + wide[j] * 0.6) * 7)
      h[i] = wide[j] * 13 + b * 2.6 + thin[j] * 4.6 + ledge * 1.15 + fine[j] * 1.9 + grit[i] * 1.5
      joint[i] = clamp(1 - abs(mid[j] + thin[j] * 0.35) * 21) * clamp(0.35 + lump[i] * 2.6)
      dust[i] = clamp(0.5 + d1[i] * 0.8 + d2[j] * 0.55 + grit[i] * 0.28)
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
      const slope = (r - l) * 0.62 + (u - d) * 0.5,
        cave = (h[X + ((x + 4) & 255)] + h[X + ((x - 4) & 255)]) * 0.5 - at
      px[i * 4] = 255 * clamp(0.55 + slope * 0.1 - cave * 0.055 - joint[i] * 0.16)
      px[i * 4 + 1] = 255 * joint[i]
      px[i * 4 + 2] = 255 * dust[i]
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

class Crust {
  constructor(room = 110000) {
    this.n = this.m = 0
    this.xyz = new Float32Array(room * 3)
    this.rgb = new Float32Array(room * 3)
    this.uv = new Float32Array(room * 2)
    this.kind = new Float32Array(room * 4)
    this.index = new Uint32Array(room * 2)
  }
  // Vertices [x,y,z,u,v,open,ice,rim], counter-clockwise from outside. u runs along the ridge and v down the slope,
  // in metres. open: how much sky it sees. ice: 0 old dark crust, 1 clean ice. rim: metres below a frosted edge.
  // na and nb, if given, are the softened normals at the ends of the face, a-d and b-c.
  face(a, b, c, d, na, nb) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      u = c[0] - a[0],
      v = c[1] - a[1],
      w = c[2] - a[2]
    let nx = y * w - z * v,
      ny = z * u - x * w,
      nz = x * v - y * u
    const q = hypot(nx, ny, nz)
    if (q < 0.01 || this.n > this.uv.length / 2 - 4) return
    nx /= q
    ny /= q
    nz /= q
    const i = this.n,
      { xyz, rgb, uv, kind } = this
    for (let k = 0; k < (d ? 4 : 3); k++) {
      const p = k === 0 ? a : k === 1 ? b : k === 2 ? c : d,
        e = p[5],
        n = this.n++,
        o = n * 3,
        N = k === 1 || k === 2 ? nb : na
      if (N) {
        nx = N[0]
        ny = N[1]
        nz = N[2]
      }
      const lit = max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]),
        steep = 1 - smooth(0.5, 0.8, ny),
        up = 0.56 + 0.24 * ny
      // The aurora lights the shaded side: teal and violet curtains, in the same bands as the ground (road.js).
      const band = 0.5 + 0.5 * sin(p[0] * 0.046 + p[2] * 0.024),
        glow = max(0, nx * GLOW[0] + ny * GLOW[1] + nz * GLOW[2]) ** 2.6 * (0.12 + 0.88 * e)
      let red,
        green,
        blue,
        sun = 0
      if ((this.lamps && !this.outer) || this.key) {
        // the cleft
        // Between its walls the sun only reaches the upper edge, and the lamps light the foot.
        let direct = lit * (0.35 + 0.65 * e),
          shine = glow * 1.12,
          warm = 0,
          cold = 1
        if (this.lamps) {
          const high = smooth(0.45, 0.95, e)
          direct = lit * high
          shine *= 0.3 + 0.7 * high
          cold = 0.55 + 0.45 * high
          for (const q of this.lamps) {
            const u = q[0] - p[0],
              v = (q[1] - p[1]) * 0.8,
              w = q[2] - p[2]
            warm += exp(-(u * u + v * v + w * w) / 9)
          }
          warm = min(warm, 1)
        } else
          shine += KEY * this.key[3] * max(0, nx * this.key[0] + ny * this.key[1] + nz * this.key[2]) ** 1.4
        red =
          direct * 1.08 +
          shine * (0.92 - 0.2 * band) +
          warm * 0.5 +
          e * up * cold * (0.115 + 0.085 * (1 - band))
        green =
          direct * 1.04 +
          shine * (0.86 + 0.14 * band) +
          warm * 0.27 +
          e * up * (0.5 + 0.5 * cold) * (0.175 + 0.185 * band)
        blue = direct * 0.95 + shine * (1.06 - 0.06 * band) + warm * 0.07 + e * up * (0.33 + 0.04 * band)
      } else {
        // Outside it: colour in the shade, and clean light on whatever faces the sun or Jupiter, which both stand low.
        // p[8]: how much of the sun gets past the neighbouring blocks. The shader gives that light its edge.
        const jove = max(0, nx * LOW[0] + ny * LOW[1] + nz * LOW[2]) ** 1.7,
          flat = abs(ny)
        sun = lit * (0.35 + 0.65 * e) * (p[8] ?? 1) + jove * (0.3 + 0.7 * e) * SHINE
        const a = e * (0.72 - 0.28 * ny) * SKY * (1 + 0.5 * (1 - flat) * (1 - min(1, sun * 2)))
        red = a * (0.12 + 0.15 * (1 - band))
        green = a * (0.14 + 0.24 * band)
        blue = a * (0.38 + 0.02 * band)
      }
      xyz[o] = p[0]
      xyz[o + 1] = p[1]
      xyz[o + 2] = p[2]
      uv[n * 2] = p[3] / 16
      uv[n * 2 + 1] = p[4] / 16
      rgb[o] = red
      rgb[o + 1] = green
      rgb[o + 2] = blue
      const m = n * 4
      kind[m] = p[6]
      kind[m + 1] = steep
      kind[m + 2] = p[7]
      kind[m + 3] = sun
    }
    const x3 = this.index
    x3[this.m++] = i
    x3[this.m++] = i + 1
    x3[this.m++] = i + 2
    if (d) {
      x3[this.m++] = i
      x3[this.m++] = i + 2
      x3[this.m++] = i + 3
    }
  }
  finish(scene, seed) {
    const g = new T.BufferGeometry()
    for (const [name, data, n] of [
      ['position', this.xyz, 3],
      ['color', this.rgb, 3],
      ['uv', this.uv, 2],
      ['kind', this.kind, 4],
    ])
      g.setAttribute(name, new T.BufferAttribute(data.slice(0, this.n * n), n))
    g.setIndex(new T.BufferAttribute(this.index.slice(0, this.m), 1))
    const m = new T.MeshBasicMaterial({ map: flutes(seed), vertexColors: true, side: T.DoubleSide })
    m.onBeforeCompile = (s) => {
      s.vertexShader =
        'attribute vec4 kind;varying vec4 vKind;\n' +
        s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvKind=kind;')
      s.fragmentShader =
        'varying vec4 vKind;\n' +
        s.fragmentShader.replace('#include <map_fragment>', '').replace(
          '#include <color_fragment>',
          `
        // Gullies run down a scarp. Grooves run along a slope.
        vec3 a=texture2D(map,vMapUv).rgb,b=texture2D(map,vMapUv*vec2(3.1,2.3)+.37).rgb;
        vec3 l=texture2D(map,vMapUv.yx*vec2(.8,.31)+.21).rgb,k=texture2D(map,vMapUv.yx*vec2(2.7,1.1)+.6).rgb;
        float steep=vKind.y,still=smoothstep(110.,330.,vFogDepth);
        float detail=mix((.6+.6*l.r)*(.7+.5*k.r),(.22+1.12*a.r)*(.42+1.*b.r),steep);
        detail=mix(detail,.93,still*.62);
        // Clean ice against dark old crust, with a ragged edge between them. Dust spills over the ledges in streaks.
        float rough=mix(l.b*.6+k.b*.4,a.b*.55+b.b*.45,steep)-.5;
        float ice=smoothstep(.3,.7,vKind.x+rough*mix(.45,1.1,steep));
        float spill=smoothstep(.5,.78,texture2D(map,vMapUv*vec2(1.9,.17)+.1).b*.75+b.b*.25)*steep*smoothstep(0.,9.,vKind.z);
        ice*=1.-.72*spill*(1.-.5*still);
        vec3 dark=mix(vec3(.088,.082,.092),vec3(.19,.174,.178),clamp(k.b*.7+a.b*.6-.2,0.,1.));
        vec3 pale=mix(vec3(.6,.73,.8),vec3(.96,.98,.95),clamp(.35+rough*1.2+steep*.35,0.,1.));
        // The shadow of the next block climbs the scarp, with an edge as ragged as the ice.
        float edge=mix(l.r,a.r,steep)-.55;
        float sun=vKind.w*mix(.12,1.,smoothstep(.34,.54,vKind.w+edge*.34*(1.-.6*still)));
        vec3 light=vColor+sun*vec3(1.,1.04,1.03);
        vec3 c=light*mix(dark,pale,ice)*detail;
        float open=(a.g*.85+b.g*.45)*steep*(1.-.8*still);
        c*=mix(vec3(1.),vec3(.16,.24,.42),min(.9,open));
        // Frost along the broken upper edge
        c+=light*vec3(.2,.27,.29)*(1.-smoothstep(0.,2.6,vKind.z))*(.35+.8*a.r);
        diffuseColor.rgb*=min(c,vec3(.97));`
        )
    }
    const mesh = new T.Mesh(g, m)
    mesh.name = 'Ganymede crust'
    scene.add(mesh)
    return g
  }
}

export function* ganymedeOf(env, taken) {
  const { course, ground, scene } = env,
    crust = new Crust(),
    rand = random(11),
    R = (a, b) => a + (b - a) * rand()
  // Distance to the road and to the nearest building, looked up on an 8 m grid. Only points close to the limit
  // need the exact value.
  const cells = new Map(),
    line = Float32Array.from(course.nodes.flatMap((n) => [n.x, n.z])),
    slack = 5.7 + course.size / 2
  const gap = (x, z) => {
    let g = 1e9
    for (const q of taken) {
      const u = q.x - x,
        v = q.z - z
      g = min(g, sqrt(u * u + v * v) - q.r)
    }
    return g
  }
  const cell = (x, z) => {
    const i = round(x / 8),
      j = round(z / 8),
      k = i * 4096 + j
    let c = cells.get(k)
    if (!c) {
      let d = 1e9
      for (let q = 0; q < line.length; q += 2) {
        const u = line[q] - i * 8,
          v = line[q + 1] - j * 8
        d = min(d, u * u + v * v)
      }
      cells.set(k, (c = [sqrt(d), gap(i * 8, j * 8)]))
    }
    return c
  }
  const vacant = (x, z, r) => {
    const g = cell(x, z)[1] - 2 - r
    return g > 5.7 || (g > -5.7 && gap(x, z) > 2 + r)
  }
  const free = (x, z, r, R = ROAD) => {
    const d = cell(x, z)[0] - R - r
    return (d > slack || (d > -slack && course.project(x, z).d > R + r)) && vacant(x, z, r)
  }
  const solids = [] // [x,z,r,group] of what already stands
  const empty = (x, z, r, g) => {
    for (const q of solids)
      if (q[3] !== g) {
        const u = q[0] - x,
          v = q[1] - z,
          w = q[2] + r
        if (u * u + v * v < w * w) return false
      }
    return true
  }

  // One tilted block. (x,z) middle of the foot of its scarp, a: direction it runs in, side: +1 or -1, the way it
  // backs off to, H: height, steps: terraces in the scarp, back: length of the back slope over height,
  // old: how dark the back is, k: coarseness.
  // For the walls of a cleft: path(u,v) instead of a straight line, reach: how close it may come to a road and not mind other
  // blocks, lean and foot: how much slope and talus to keep, deep: how much of the sky is hidden at its foot.
  function block(
    x,
    z,
    a,
    side,
    len,
    H,
    {
      group,
      steps = 2,
      back = 2.2,
      old = 0.5,
      k = 1,
      ends = 0.35,
      loose = true,
      path,
      reach,
      lean = 1,
      foot: apron = 1,
      deep: dusk = 0,
    } = {}
  ) {
    const ux = sin(a),
      uz = -cos(a),
      vx = -uz * side,
      vz = ux * side,
      ds = clamp(H * 0.15, 2.6, 6) * k,
      n = max(3, round(len / ds)),
      amp = (0.6 + H * 0.062) * (k > 1 ? 0.6 : 1)
    const P1 = R(0, TAU),
      P2 = R(0, TAU),
      salt = R(0, 99)
    const at = path ?? ((u, v) => [x + ux * u + vx * v, z + uz * u + vz * v])
    const face = -(vx * SUN[0] + vz * SUN[2]) / hypot(SUN[0], SUN[2]) // 1: the scarp looks straight at the sun
    // Cross faults: every few stations the block steps up or down and sideways.
    let left = 0,
      high = 1,
      shift = 0,
      cut = 0,
      bench = [],
      gully = 0,
      hold = 0,
      last = null,
      run = []
    const rows = [],
      lie = []
    // Room for the back slope at every station. Where a road or a building is in the way it falls more steeply.
    for (let i = 0; i <= n; i++) {
      let q = 0
      const u = (i / n - 0.5) * len
      for (; q < H * (back + 1); q += 5) {
        const w = at(u, q)
        if (!free(w[0], w[1], 2.5, reach)) break
      }
      lie.push(q - 4)
    }
    for (let i = 1; i <= n; i++) lie[i] = min(lie[i], lie[i - 1] + ds)
    for (let i = n; i--;) lie[i] = min(lie[i], lie[i + 1] + ds)
    for (let i = 0; i <= n; i++) {
      let fault = false
      if (left-- <= 0) {
        fault = i > 0
        left = round(R(3, 8.5))
        shift += i ? R(-1, 1) * (1.2 + H * 0.07) : 0
        shift *= 0.8
        high = R(0.74, 1.1)
        if (rand() < 0.16) high *= 0.62
        cut = R(0.2, 0.34)
        bench = Array.from({ length: steps - 1 }, (_, j) => [
          (j + 1) / steps + R(-0.14, 0.14),
          ((R(0.05, 0.3) * H) / steps) * 1.5,
          R(-0.045, 0.045),
        ])
      }
      if (hold-- <= 0) {
        gully = gully > 0 ? -R(0.4, 1) : R(0.3, 1)
        hold = floor(rand() * 3)
      }
      const g = gully + R(-0.2, 0.2),
        u = (i / n - 0.5) * len + R(-0.2, 0.2) * ds,
        e = min(i, n - i) / n,
        tip = lerp(ends, 1, smooth(0, 0.3, e + 0.01)) * (e < 0.01 ? 0.6 : 1)
      const h0 =
          H *
          tip *
          high *
          (1 + 0.1 * sin((u * 0.07) / k + P1) + 0.06 * sin((u * 0.19) / k + P2)) *
          (1 - 0.05 * max(0, g)),
        room = lie[i] - max(0, shift)
      const h = min(h0, max(1.5, room * 0.62))
      const deep = max(0, g),
        p = [],
        put = (v, y, open, ice, rim) => p.push([v + shift, y, open, ice, rim])
      const foot = h * cut * (1 + 0.42 * g) * apron,
        t = foot * 1.45 * apron
      put(-t, -1.2, 1, 0.42, 9)
      put(-t * 0.45, foot * 0.42, 0.93, 0.66, 9)
      let v = g * amp,
        y = foot
      put(v, y, 0.6 - 0.2 * deep, 0.62 - 0.3 * deep, 9)
      for (let j = 0; j < steps; j++) {
        if (j < steps - 1) {
          bench[j][0] = clamp(
            bench[j][0] + bench[j][2] + R(-0.03, 0.03),
            (j + 0.45) / steps,
            (j + 1.5) / steps
          )
          bench[j][1] = max(0.25, bench[j][1] * R(0.75, 1.25))
        }
        const top = j < steps - 1 ? lerp(foot, h, bench[j][0]) : h,
          rise = max(0.4, top - y)
        v += rise * R(0.2, 0.34) * lean
        y = top
        put(
          v,
          y,
          1 - 0.3 * deep * (j < steps - 1 ? 1 : 0.4),
          1 - 0.35 * deep,
          j < steps - 1 && rand() < 0.6 ? 3 : 0
        )
        if (j < steps - 1) {
          v += bench[j][1] * (1 + 0.3 * g)
          y -= bench[j][1] * 0.1
          put(v, y, 0.7 - 0.2 * deep, 0.66 - 0.4 * deep, 9)
        }
      }
      const B = min(h * back, lie[i] - v - shift),
        ice = 1 - old
      put(v + 0.7 + h * 0.03, y * 0.985, 1, ice * 0.6 + 0.3, 1.2)
      const b1 = R(0.28, 0.4),
        y1 = h * R(0.64, 0.74)
      put(v + B * b1, y1, 1, ice, 9)
      put(v + B * (b1 + 0.025), y1 - h * R(0.07, 0.15), 0.7, ice + 0.3, 0.8)
      put(v + B * R(0.66, 0.76), h * R(0.2, 0.3), 1, ice, 9)
      put(v + B, -1.6, 0.9, ice * 0.8, 9)
      const pos = p.map(([q, y, o, c, r]) => {
        const w = at(u, q)
        return [w[0], ground(w[0], w[1]) + y, w[1], u + salt, 0, o, c, r]
      })
      // The sun is low. Below a wandering line a scarp lies in the shadow of its neighbours, and one that faces away
      // from the sun shades its own ledges.
      if (!dusk) {
        const full = smooth(0.4, 0.7, face),
          line = 0.55 + 0.33 * full + 0.13 * sin((u * 0.05) / k + P1) + 0.07 * sin((u * 0.14) / k + P2)
        for (let j = 0; j < pos.length - 6; j++)
          pos[j][8] =
            smooth(0, 0.25, face) * (1.25 - 0.25 * full) * smooth(line - 0.3, line + 0.12, p[j][1] / h)
        for (let j = pos.length - 5; j < pos.length; j++) pos[j][8] = 1 - 0.6 * old
      }
      if (dusk)
        for (let j = 0; j < pos.length - 4; j++) pos[j][5] *= 1 - dusk * (1 - smooth(0, 1, p[j][1] / h))
      let down = 0
      for (let j = 1; j < pos.length; j++) {
        down += hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1])
        pos[j][4] = -down
      }
      let ok = B > h * 0.7
      for (let j = 0; j < pos.length && ok; j++) {
        const w = pos[j]
        ok =
          free(w[0], w[2], 1, reach) &&
          (reach || (j !== 2 && j < pos.length - 2) || empty(w[0], w[2], 0, group))
      }
      rows.push(ok ? { pos, fault, u, p, h } : null)
    }
    // Drop short leftovers. A run that has to stop short of a road or a building steps down to the ground.
    for (let i = 0; i <= n;) {
      let j = i
      while (rows[j]) j++
      if (j - i < 4) rows.fill(null, i, j)
      else
        for (let q = i; q < j; q++) {
          const f = [0.3, 0.62, 0.88][min(q - i, j - 1 - q)]
          if (f)
            rows[q].pos.forEach((w, k) => {
              const y = rows[q].p[k][1]
              if (y > 0) {
                w[1] -= y * (1 - f)
                rows[q].p[k][1] = y * f
              }
            })
        }
      i = j + 1
    }
    const cap = (r, s) => {
      // the broken end of a block
      crust.outer = true
      const q = r.pos,
        deep = (j) => [q[j][0], min(q[j][1], ground(q[j][0], q[j][2])) - 1.5, q[j][2]]
      for (let j = 1; j < q.length; j++) {
        const A = q[j - 1],
          B = q[j],
          a = deep(j - 1),
          b = deep(j),
          U = (w) => [w[3] + r.p[q.indexOf(w)][0], -w[1]]
        const f = (w, y, o) => [w[0], y, w[2], ...U(w).map((t, i) => (i ? -y : t)), o, 0.62, 9, w[8]]
        const l = [f(A, a[1], 0.42), f(B, b[1], 0.42), f(B, B[1], 0.95), f(A, A[1], 0.95)]
        if (s * side > 0) crust.face(l[2], l[1], l[0], l[3])
        else crust.face(l[1], l[2], l[3], l[0])
      }
    }
    let made = 0,
      strips = []
    for (let i = 0; i <= n; i++) {
      const b = rows[i],
        a = rows[i - 1]
      if (!b) {
        if (a) {
          flush()
          cap(a, 1)
        }
        continue
      }
      if (!a) cap(b, -1)
      else if (b.fault) {
        // keep both walls of the fault, a hand's breadth apart
        const c = b.pos.map((q, j) => {
          const w = a.pos[j],
            s = a.p[j]
          const t = at(b.u, s[0])
          return [t[0], ground(t[0], t[1]) + s[1], t[1], b.u + salt, w[4], w[5], w[6], w[7], w[8]]
        })
        strips.push([a.pos, c])
        flush()
        made++
        // The wall of the fault is whatever lies between the two profiles
        const wall = (q, p) =>
          q.map((w, j) => [
            w[0],
            w[1],
            w[2],
            w[3] + p[j][0],
            -w[1],
            dusk && j < q.length - 5 ? 0.12 : 0.8,
            0.72,
            9,
            w[8],
          ])
        strips.push([wall(c, a.p), wall(b.pos, b.p)])
        // In a cleft a step that happens to face the sun would shine like a hole in the dark wall. It takes the light of the wall.
        if (dusk) {
          const o = at(b.u, 0),
            q = at(b.u, 1),
            l = hypot(o[0] - q[0], o[1] - q[1])
          flush([(o[0] - q[0]) / l, 0, (o[1] - q[1]) / l])
        } else flush()
      } else {
        strips.push([a.pos, b.pos])
        made++
      }
      if (i & 1 || !a) solids.push([b.pos[3][0], b.pos[3][2], max(3, b.h * 0.6), group])
    }
    flush()
    // Light runs softly round the buttresses, and stays hard at the ledges and the faults. The normals given here point
    // out of the ice. The triangles are wound the other way, which does not show: both sides are drawn.
    function flush(one) {
      const N = strips.map(([a, b]) =>
        a.slice(1).map((d, j) => {
          const p = a[j],
            q = b[j],
            x = q[0] - p[0],
            y = q[1] - p[1],
            z = q[2] - p[2],
            u = d[0] - p[0],
            v = d[1] - p[1],
            w = d[2] - p[2],
            nx = (z * v - y * w) * side,
            ny = (x * w - z * u) * side,
            nz = (y * u - x * v) * side,
            l = hypot(nx, ny, nz) || 1
          return [nx / l, ny / l, nz / l]
        })
      )
      const soft = (p, q) => {
        if (!q) return p
        const x = p[0] + q[0] * 0.75,
          y = p[1] + q[1] * 0.75,
          z = p[2] + q[2] * 0.75,
          l = hypot(x, y, z) || 1
        return [x / l, y / l, z / l]
      }
      strips.forEach(([a, b], i) => {
        for (let j = 1; j < a.length; j++) {
          crust.outer = j > a.length - 6
          const n = N[i][j - 1],
            l = one ?? soft(n, N[i - 1]?.[j - 1]),
            r = one ?? soft(n, N[i + 1]?.[j - 1])
          if (side > 0) crust.face(a[j - 1], b[j - 1], b[j], a[j], l, r)
          else crust.face(a[j], b[j], b[j - 1], a[j - 1], l, r)
        }
      })
      strips = []
    }
    if (loose && made > 2)
      for (const r of rows)
        if (r && rand() < 0.5) {
          const w = at(r.u, r.p[0][0] - R(0, 4))
          boulder(w[0], w[1], R(0.4, 1) + rand() ** 4 * 2.6, a, group)
        }
    return made
  }
  // A joint block: roughly square, with a sloping top, turned the way the grooves run.
  function boulder(x, z, r, a, group, ice = R(0.2, 1)) {
    if (!free(x, z, r * 1.3) || (r > 1.4 && !empty(x, z, r * 0.4, group))) return
    const c = cos(a + R(-0.3, 0.3)),
      s = sin(a + R(-0.3, 0.3)),
      y = ground(x, z) - 0.4,
      w = r * R(0.7, 1.4),
      d = r * R(0.6, 1),
      h = r * R(0.6, 1.7),
      tx = R(-0.5, 0.5),
      tz = R(-0.4, 0.4),
      k = R(0.72, 0.95),
      salt = R(0, 50)
    const base = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => [i * w * R(0.85, 1.1), j * d * R(0.85, 1.1)])
    const V = ([p, q], t, o, m) => [
      x + p * c - q * s,
      y + t,
      z + p * s + q * c,
      p + q + salt,
      -t,
      o,
      m,
      t > 0.1 ? 0 : 9,
    ]
    const top = ([p, q]) => V([p * k, q * k], max(0.3, h + p * tx + q * tz), 1, ice * 0.7)
    for (let i = 0; i < 4; i++) {
      const p = base[i],
        q = base[(i + 1) % 4]
      crust.face(V(q, -0.8, 0.55, ice), V(p, -0.8, 0.55, ice), top(p), top(q))
    }
    crust.face(top(base[3]), top(base[2]), top(base[1]), top(base[0]))
  }
  // Grooved plain: low parallel ridges, close together and all of a height, that cut across whatever was there.
  function lane(x, z, a, n, len, gap, h, old) {
    const px = cos(a),
      pz = sin(a),
      ux = sin(a),
      uz = -cos(a),
      m = max(4, round(len / 9)),
      P = R(0, TAU)
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * gap + R(-0.12, 0.12) * gap,
        H = h * R(0.6, 1.2) * (1 - 0.5 * abs((2 * i) / (n - 1) - 1) ** 3),
        shift = R(-0.16, 0.16) * len,
        w = gap * 0.5,
        spot = (j) => {
          const u = (j / m - 0.5) * len + shift,
            s = off + sin(u * 0.017 + P) * gap * 0.9
          return [x + px * s + ux * u, z + pz * s + uz * u]
        }
      // Metres of clear ground along the ridge, so that it runs out before a road or a building
      const run = Array.from({ length: m + 1 }, (_, j) => {
        const q = spot(j)
        return j && j < m && free(q[0], q[1], w + 2.5) && empty(q[0], q[1], 1, -1) ? 9 : 0
      })
      for (let j = 1; j <= m; j++) if (run[j]) run[j] = min(3, run[j - 1] + 1)
      for (let j = m; j--;) if (run[j]) run[j] = min(run[j], run[j + 1] + 1)
      let last = null
      for (let j = 0; j <= m; j++) {
        const near = run[j] || run[j - 1] || run[j + 1],
          y = ((H * run[j]) / 3) * R(0.8, 1.15),
          q = spot(j),
          u = (j / m - 0.5) * len
        const row = near
          ? [
              [-w, -0.5, 0.7, 0.5],
              [-w * 0.42, y * 0.8, 1, 1],
              [-w * 0.18, y, 1, 0.9],
              [w * 0.3, y * 0.5, 1, 1 - old],
              [w, -0.5, 0.75, 0.8 - old],
            ].map(([v, t, o, c], i) => {
              const X = q[0] + px * v,
                Z = q[1] + pz * v
              return [
                X,
                ground(X, Z) + (run[j] ? t : -0.6),
                Z,
                u,
                v * 1.2,
                o,
                c,
                i === 2 ? 0 : i === 1 ? 0.8 : 9,
                0.72,
              ]
            })
          : null
        if (row && last) for (let q = 1; q < 5; q++) crust.face(row[q], row[q - 1], last[q - 1], last[q])
        last = row
      }
    }
  }
  // Two families of faults, one older. Everything follows one or the other.
  const strike = [0.62, 2.05],
    near = (a) => {
      let b = strike[0],
        e = 9
      for (const s of strike)
        for (const t of [s, s + TAU / 2, s - TAU / 2, s + TAU]) {
          const d = abs(t - a)
          if (d < e) {
            e = d
            b = t
          }
        }
      return b
    }
  const heads = []
  for (let s = 0; s < course.len; s += 12) {
    const p = course.at(s)
    if (sin(p.a) * JOVE[0] - cos(p.a) * JOVE[1] > 0.8) heads.push(p)
  }
  const vista = (x, z) =>
    heads.some((p) => {
      const u = x - p.x,
        v = z - p.z,
        d = hypot(u, v)
      return d > 30 && d < 300 && (u * JOVE[0] + v * JOVE[1]) / d > 0.965
    })
  const tower = course.at(0.49 * course.len, 43),
    posts = []
  for (let s = -20; s < 70; s += 15) posts.push(course.at(s))
  for (let s = 0.33 * course.len; s < 0.44 * course.len; s += 20) posts.push(course.at(s))
  const open = (x, z, r) =>
    posts.every((p) => {
      const u = x - p.x,
        v = z - p.z,
        U = tower.x - p.x,
        V = tower.z - p.z,
        D = hypot(U, V),
        t = (u * U + v * V) / D
      return t < 0 || t > D || abs(u * V - v * U) / D > r + 6 + t * 0.13
    })
  let group = 0

  // Great scarps stand at the end of the longest views, ahead of a driver who is about to turn away.
  const views = [],
    heroes = []
  for (let s = 0; s < course.len; s += 10) {
    const p = course.at(s),
      u = sin(p.a),
      v = -cos(p.a)
    for (let d = 70; d <= 170; d += 16) {
      const x = p.x + u * d,
        z = p.z + v * d,
        c = cell(x, z)
      if (min(c[0] - ROAD, c[1]) < 16 || vista(x, z) || !open(x, z, 40)) continue
      let r = 0
      while (r < 40 && free(x, z, r + 3)) r += 3
      if (r >= 21) views.push([r + R(0, 6) - abs(d - 115) * 0.08, x, z, p.a, r])
    }
  }
  views.sort((a, b) => b[0] - a[0])
  for (const [, x, z, a, r] of views) {
    if (heroes.length > 4 || heroes.some((q) => hypot(q[0] - x, q[1] - z) < 140)) continue
    heroes.push([x, z])
    const g = ++group,
      H = R(35, 47),
      t = a + TAU / 4 + R(-0.3, 0.3)
    block(x - sin(a) * r * 0.55, z + cos(a) * r * 0.55, t, -1, r * 2.5, H * 0.42, {
      group: g,
      steps: 2,
      old: 0.2,
    })
    block(x - sin(a) * r * 0.1, z + cos(a) * r * 0.1, t + R(-0.1, 0.1), -1, r * 2.7, H, {
      group: g,
      steps: 2,
      old: 0.75,
    })
  }
  // Bright grooved lanes across the plain, and a few old furrows. The scarps rise out of them.
  for (let i = 0; i < 18; i++) {
    const p = course.at((course.len * (i + rand() * 0.7)) / 18, (rand() < 0.5 ? -1 : 1) * R(34, 90))
    if (vacant(p.x, p.z, 10))
      lane(
        p.x,
        p.z,
        strike[i % 3 ? 0 : 1] + R(-0.1, 0.1),
        round(R(4, 8)),
        R(70, 140),
        R(7, 11),
        R(1.8, 4),
        i % 4 === 3 ? 0.9 : 0.1
      )
  }
  // Scarps beside the road, facing it, in runs of uneven height with gaps between them.
  for (const side of [-1, 1])
    for (let s = R(0, 30); s < course.len;) {
      const f = s / course.len,
        len = R(34, 78)
      if (sin(4 * TAU * f + 1.9 * side) < -0.35) {
        s += 14
        continue
      }
      const p = course.at(s + len / 2),
        q = course.at(s + len / 2, side * (25 + rand() * rand() * 22)),
        mass = 0.5 + 0.5 * cos(13 * f + side * 2)
      let H = 6 + mass * 18 + R(0, 6)
      if (rand() < 0.22) H = R(3, 5)
      if (vista(q.x, q.z) || !open(q.x, q.z, H)) H = min(H, R(3, 5))
      const t = lerp(
        p.a,
        p.a +
          clamp(((((near(p.a) - p.a + TAU / 4) % (TAU / 2)) + TAU / 2) % (TAU / 2)) - TAU / 4, -0.35, 0.35),
        0.8
      )
      const g = ++group,
        m = block(q.x, q.z, t, side, len, H, {
          group: g,
          steps: H > 15 ? 3 : H > 8 ? 2 : 1,
          old: rand() < 0.5 ? 0.85 : 0.15,
        })
      // Often a second block stands behind the first, higher and offset
      if (m > 3 && rand() < 0.45) {
        const b = course.at(s + len / 2 + R(-14, 14), side * (27 + H * 2.3))
        block(
          b.x,
          b.z,
          t + R(-0.06, 0.06),
          side,
          len * R(0.8, 1.3),
          vista(b.x, b.z) || !open(b.x, b.z, H * 2) ? 4 : H * R(1.05, 1.5),
          { group: g, steps: 2, old: 0.6 }
        )
      }
      s += len * R(0.8, 1.15) + (rand() < 0.4 ? R(18, 40) : 0)
      yield
    }
  // Stepped blocks: steps of broken crust.
  for (let i = 0; i < 40; i++) {
    const p = course.at((course.len * (i + rand())) / 40, (rand() < 0.5 ? -1 : 1) * R(24, 58)),
      r = R(2, 4.6),
      a = near(p.a)
    group++
    if (!free(p.x, p.z, r + 2) || !empty(p.x, p.z, r, 0)) continue
    for (let k = 0; k < 5; k++) {
      const t = (k - 2) * r * 0.8,
        w = R(-0.5, 0.5) * r
      boulder(p.x + sin(a) * t + cos(a) * w, p.z - cos(a) * t + sin(a) * w, r * R(0.35, 1.05), a, group)
    }
    solids.push([p.x, p.z, r * 1.5, group])
  }
  skyline()
  // One scarp by hand, for the long left-hander after the second gate.
  {
    const p = course.at(0.6 * course.len),
      q = course.at(0.6 * course.len, 58)
    block(q.x, q.z, p.a + 0.12, 1, 105, 25, { group: ++group, steps: 3, old: 0.8 })
  }
  // An unbroken stepped scarp around the horizon, and behind it the ends and faces of blocks four times the size.
  function skyline() {
    const { x: cx, z: cz } = course.center,
      reach = (a) => {
        const u = sin(a),
          v = cos(a)
        let d = 0
        for (let i = 0; i < line.length; i += 2) d = max(d, (line[i] - cx) * u + (line[i + 1] - cz) * v)
        return d
      }
    const m = 230,
      ring = []
    let lift = 1,
      set = 0,
      left = 0
    for (let i = 0; i < m; i++) {
      if (left-- <= 0) {
        left = round(R(3, 10))
        lift = R(0.6, 1.35)
        set = R(-7, 7)
      }
      const a = (i * TAU) / m,
        u = sin(a),
        v = cos(a),
        far = 1 - 0.6 * smooth(0.93, 0.985, u * JOVE[0] + v * JOVE[1]),
        big = (10 + 4 * sin(a * 5 + 1) + 3 * sin(a * 13)) * (i > m - 3 ? 1 : lift) * far,
        d = reach(a) + 52 + 9 * sin(a * 6) + (i > m - 3 ? 0 : set),
        g = R(-2.4, 2.4)
      ring.push(
        [
          [-9, -2, 1, 0.4, 9],
          [0, big * 0.3, 0.7, 0.8, 9],
          [3 + g, big * 0.72, 1, 1, 0],
          [8 + g, big * 0.69, 0.7, 0.3, 9],
          [11 + g * 2, big * 1.1, 1, 1, 0],
          [40, big * 0.8, 1, 0.05, 9],
        ].map(([q, y, o, c, r]) => {
          const x = cx + u * (d + q),
            z = cz + v * (d + q),
            k = smooth(0, 20, min(...taken.map((t) => hypot(t.x - x, t.z - z) - t.r)))
          return [x, ground(x, z) + (y > 0 ? y * k - 2 * (1 - k) : y), z, a * 330, -q - y, o, c, r]
        })
      )
    }
    ring.forEach((row, i) => {
      const o = ring[(i + 1) % m]
      for (let k = 1; k < 6; k++) crust.face(row[k - 1], row[k], o[k], o[k - 1])
    })
    const N = 30
    for (let i = 0; i < N; i++) {
      const a = ((i + R(-0.25, 0.25)) * TAU) / N,
        u = sin(a),
        v = cos(a),
        gap = smooth(0.9, 0.975, u * JOVE[0] + v * JOVE[1]),
        d = reach(a) + 92 + R(-12, 34),
        x = cx + u * d,
        z = cz + v * d
      let H = (20 + 13 * sin(a * 3 + 2) + 9 * sin(a * 8) + R(-5, 9)) * (1 - 0.8 * gap)
      if ([-55, 0, 55].some((q) => vista(x + cos(a) * q, z - sin(a) * q))) H = min(H, 9)
      if (H < 7) continue
      // The scarp looks inward, turned towards the nearest family of faults, so neighbours overlap like roof tiles.
      const t = a + TAU / 4,
        s = t + clamp(((((near(t) - t + TAU / 4) % (TAU / 2)) + TAU / 2) % (TAU / 2)) - TAU / 4, -0.45, 0.45)
      block(x, z, s, -1, R(85, 150), H, {
        group: 1e4 + i,
        steps: H > 26 ? 3 : 2,
        back: 1.5,
        old: i % 3 ? 0.75 : 0.2,
        k: 1.9,
        loose: false,
      })
    }
  }
  yield
  cleft(block, crust, course)
  yield // last, so the random numbers above stay what they were
  const geometry = crust.finish(scene, 4177)
  scene.userData.iceLight = iceLight(geometry, SUN, course.center, false, 2)
}
