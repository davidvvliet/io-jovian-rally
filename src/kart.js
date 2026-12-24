// Six racers and their pilots, at work. kartbodies.js draws them, kartforge.js holds the tools, liveries.js the extra paint.
// Kestrel 07 is id 0, the rivals are 1 to 5.
//
// Axes: +z is the nose, y=0 the road, metres. The hubs sit at x +-1.31, z +-1.334 on every kart, because the
// physics, the dust and the skids know them there. exits says where each kart's flames leave.
//
// DRAW CALLS, four a kart: the kart, its sun shadow (same buffers, flattened),
// the contact shade, and one additive mesh for jets, lamp halos and Halcyon's dome.
// Wheels, suspension, arms, torso and head are posed in the vertex shader from
// seven small matrices, so nothing here needs a mesh of its own.
//
// The light is that of a console of 2004, on purpose: worked out at the corners of the model and smooth between
// them, a warm sun against coloured shade, and one small painted picture of a sky laid over paint and metal by the
// direction they face. Worn edges, dirt and corner shade are painted into the corners once (bake below).
import * as T from 'three'
import { weld } from './weld.js'
import { kartShade } from './shade.js'
import { struck, hop } from './front.js'
import { PI, TAU, group, makeCanvas, random, clamp, lerp, finishBuild } from './mesh.js'
import { sides, sin, cos, abs, X, V, cells, occlusion, settle, worn, lowest } from './kartforge.js'
import { kits, build, HUBS } from './kartbodies.js'
export const teams = [0xff3d0a, 0x019eff, 0xfbc517, 0x01d094, 0xdd2044, 0x9849f0]
const v = new T.Vector3()

// ---- Shared maps ----
let maps
function paintMaps() {
  // Marks: red prints off-white, green prints black, blue the team colour.
  const g = makeCanvas(512, 512),
    W = '#f00',
    K = '#0f0',
    C = '#00f'
  g.fillStyle = '#000'
  g.fillRect(0, 0, 512, 512)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  kits.forEach((k, i) => {
    let [x, y, w, h] = cells.num(i)
    g.save()
    g.beginPath()
    g.rect(x + 2, y + 2, w - 4, h - 4)
    g.clip()
    g.font = 'italic 900 92px "Arial Black",Impact,Arial'
    g.fillStyle = W
    g.fillText(k.num, x + w / 2 - 3, y + h / 2 + 5, w - 14)
    g.restore()
    ;[x, y, w, h] = cells.name(i)
    g.font = 'italic 900 38px "Arial Black",Impact,Arial'
    g.fillStyle = W
    g.fillText(k.name, x + w / 2, y + h / 2 + 2, w - 14)
  })
  let [x, y] = cells.hazard
  g.save()
  g.beginPath()
  g.rect(x + 2, y + 2, 124, 44)
  g.clip()
  g.fillStyle = K
  g.fillRect(x, y, 128, 48)
  g.fillStyle = W
  for (let i = -2; i < 8; i++) {
    g.beginPath()
    g.moveTo(x + i * 24, y + 48)
    g.lineTo(x + i * 24 + 12, y + 48)
    g.lineTo(x + i * 24 + 44, y)
    g.lineTo(x + i * 24 + 32, y)
    g.fill()
  }
  g.restore()
  ;[x, y] = cells.arrow
  g.fillStyle = W
  g.beginPath()
  g.moveTo(x + 32, y + 4)
  g.lineTo(x + 58, y + 42)
  g.lineTo(x + 6, y + 42)
  g.fill()
  ;[x, y] = cells.stencil
  g.font = '900 15px Arial'
  g.fillText('LOX', x + 32, y + 12)
  g.fillText('VENT', x + 32, y + 28)
  g.fillRect(x + 6, y + 39, 52, 3)
  ;[x, y] = cells.bars
  for (let i = 0; i < 3; i++) {
    g.beginPath()
    g.moveTo(x + 4 + i * 20, y + 92)
    g.lineTo(x + 14 + i * 20, y + 92)
    g.lineTo(x + 22 + i * 20, y + 4)
    g.lineTo(x + 12 + i * 20, y + 4)
    g.fill()
  }
  // What the road has done to them: stone chips, long scratches, rubber thrown back by a wheel (it begins on the left)
  {
    const r = random(31),
      soft = (c, a) => (c === 'r' ? `rgba(255,0,0,${a})` : `rgba(0,255,0,${a})`)
    let [x, y, w, h] = cells.chips
    for (let i = 0; i < 190; i++) {
      const px = x + 8 + r() * (w - 16),
        py = y + h - 8 - r() ** 1.6 * (h - 16),
        q = 0.55 + r() ** 5 * 2.3
      g.fillStyle = soft(r() > 0.4 ? 'g' : 'r', 0.4 + 0.4 * r())
      g.beginPath()
      for (let n = 0; n < 5; n++) {
        const a = (n / 5) * TAU,
          e = q * (0.5 + 0.8 * r())
        g.lineTo(px + cos(a) * e * 1.3, py + sin(a) * e)
      }
      g.fill()
    }
    ;[x, y, w, h] = cells.scratch
    g.lineCap = 'round'
    for (let i = 0; i < 46; i++) {
      const l = 14 + r() ** 2 * 150,
        px = x + 8 + r() * (w - 16 - l),
        py = y + 8 + r() * (h - 16),
        d = (r() - 0.5) * 14,
        f = (q) => Math.min(y + h - 6, Math.max(y + 6, q))
      g.strokeStyle = soft(r() > 0.25 ? 'r' : 'g', 0.25 + r() * 0.55)
      g.lineWidth = 0.7 + r() * 1.5
      g.beginPath()
      g.moveTo(px, py)
      g.quadraticCurveTo(px + l * 0.5, f(py + d * 0.2), px + l, f(py + d))
      g.stroke()
    }
    ;[x, y, w, h] = cells.scuff
    for (let i = 0; i < 70; i++) {
      const l = 40 + r() ** 1.6 * 150,
        b = x + 5 + r() ** 2 * 46,
        py = y + 10 + r() * (h - 20),
        q = g.createLinearGradient(b, 0, b + l, 0)
      q.addColorStop(0, soft('g', 0))
      q.addColorStop(0.16, soft('g', 0.1 + r() * 0.34))
      q.addColorStop(1, soft('g', 0))
      g.fillStyle = q
      g.beginPath()
      g.ellipse(b + l / 2, py, l / 2, 1.2 + r() * 4.5, (r() - 0.5) * 0.05, 0, TAU)
      g.fill()
    }
  }
  const marks = new T.CanvasTexture(g.canvas)
  marks.anisotropy = 4
  // The paint work, tiling over 1.6 m. Red: broad strokes and dents. Green: dirt that has run down. Blue: scratches and chips
  const S = 512,
    r = random(77),
    coat = (draw, dark) => {
      const x = makeCanvas(S, S)
      x.fillStyle = dark
      x.fillRect(0, 0, S, S)
      const lay = (tone, px, py, w, h, a, tilt = 0) => {
        for (const i of [-S, 0, S])
          for (const j of [-S, 0, S]) {
            if (abs(px + i - S / 2) > S / 2 + w + h || abs(py + j - S / 2) > S / 2 + w + h) continue
            x.save()
            x.translate(px + i, py + j)
            x.rotate(tilt)
            x.scale(w, h)
            const q = x.createRadialGradient(0, 0, 0, 0, 0, 1),
              c = 'rgba(' + tone + ',' + tone + ',' + tone + ','
            q.addColorStop(0, c + a + ')')
            q.addColorStop(0.62, c + a * 0.75 + ')')
            q.addColorStop(1, c + '0)')
            x.fillStyle = q
            x.fillRect(-1, -1, 2, 2)
            x.restore()
          }
      }
      draw(lay, x)
      return x.getImageData(0, 0, S, S).data
    }
  const tone = coat((lay) => {
    for (let i = 0; i < 70; i++)
      lay(r() > 0.5 ? 225 : 35, r() * S, r() * S, 60 + r() * 110, 10 + r() * 26, 0.2, (r() - 0.5) * 0.3)
    for (let i = 0; i < 120; i++)
      lay(r() > 0.5 ? 240 : 20, r() * S, r() * S, 18 + r() * 50, 2 + r() * 5, 0.22, (r() - 0.5) * 0.22)
    for (let i = 0; i < 16; i++) {
      const x = r() * S,
        y = r() * S,
        q = 9 + r() * 16
      lay(20, x, y - q * 0.35, q, q * 0.8, 0.3)
      lay(245, x, y + q * 0.45, q * 0.8, q * 0.45, 0.34)
    } // dents: dark above, light below
  }, '#808080')
  const dirt = coat((lay) => {
    for (let i = 0; i < 44; i++) lay(255, r() * S, r() * S, 16 + r() * 46, 12 + r() * 36, 0.3, r() * 3)
    for (let i = 0; i < 80; i++) {
      const x = r() * S,
        y = r() * S,
        l = 24 + r() ** 2 * 150
      lay(255, x, y + l * 0.8, 1.6 + r() * 5, l, 0.42)
      lay(255, x, y, 3 + r() * 7, 5 + r() * 7, 0.45)
    } // runs, thicker where they start
    for (let i = 0; i < 30; i++) lay(0, r() * S, r() * S, 14 + r() * 40, 8 + r() * 20, 0.35, r() * 3)
  }, '#303030')
  const chips = coat((lay, x) => {
    for (let i = 0; i < 150; i++)
      lay(255, r() * S, r() * S, 1.5 + r() ** 3 * 9, 1.5 + r() ** 3 * 6, 0.95, r() * 3)
    x.lineCap = 'round'
    for (let i = 0; i < 90; i++) {
      const a = (r() - 0.5) * 0.8,
        l = 10 + r() ** 2 * 90,
        u = r() * S,
        w = r() * S
      x.strokeStyle = 'rgba(255,255,255,' + (0.25 + r() * 0.5) + ')'
      x.lineWidth = 0.8 + r() * 1.4
      x.beginPath()
      x.moveTo(u, w)
      x.lineTo(u + cos(a) * l, w + sin(a) * l)
      x.stroke()
    }
  }, '#000')
  const px = makeCanvas(S, S),
    im0 = px.createImageData(S, S)
  for (let i = 0; i < S * S * 4; i += 4) {
    im0.data[i] = tone[i]
    im0.data[i + 1] = dirt[i]
    im0.data[i + 2] = chips[i]
    im0.data[i + 3] = 255
  }
  px.putImageData(im0, 0, 0)
  const brush = new T.CanvasTexture(px.canvas)
  brush.wrapS = brush.wrapT = T.RepeatWrapping
  brush.anisotropy = 4
  // The sky every shiny thing mirrors: one small painting, looked up by the way a surface faces.
  // Red: the sky with its clear band. Green: the lit ground. Blue: clouds and the sun, which take the light's own colour
  const Q = 128,
    sk = makeCanvas(Q, Q),
    im = sk.createImageData(Q, Q),
    st = (a, b, x) => {
      x = clamp((x - a) / (b - a))
      return x * x * (3 - 2 * x)
    }
  for (let y = 0; y < Q; y++)
    for (let x = 0; x < Q; x++) {
      const u = ((x + 0.5) / Q) * 2 - 1,
        h = 1 - ((y + 0.5) / Q) * 2,
        i = (y * Q + x) * 4,
        e = h - 0.05 * sin(u * 5 + 1) - 0.03 * sin(u * 11)
      const hill = 0.02 + 0.07 * Math.max(0, sin(u * 3.1 + 0.6)) + 0.05 * Math.max(0, sin(u * 7.3 + 2))
      const band = st(0.34, 0.4, e) * (1 - st(0.56, 0.74, e)),
        dusk = Math.exp(-Math.max(0, h - hill) * 4.2)
      const cloud =
        st(0.6, 0.64, h + 0.05 * sin(u * 6.2 + 0.8) + 0.02 * sin(u * 17)) *
        (1 - st(0.7, 0.8, h + 0.03 * sin(u * 9))) *
        st(-0.75, -0.35, u) *
        (1 - st(0.45, 0.8, u))
      const day = st(hill - 0.015, hill + 0.015, h)
      im.data[i] = 255 * clamp(day * (0.1 + 0.52 * dusk + 0.62 * band))
      im.data[i + 1] = 255 * clamp((1 - day) * (0.35 + 0.55 * Math.exp(h * 3.4)))
      im.data[i + 2] = 255 * clamp(day * (0.55 * cloud + 0.95 * st(0.17, 0.1, Math.hypot(u + 0.42, h - 0.6))))
      im.data[i + 3] = 255
    }
  sk.putImageData(im, 0, 0)
  const sky = new T.CanvasTexture(sk.canvas)
  // Contact shade: soft tyre patches and floor, nose toward the top of the map.
  const s = makeCanvas(128, 160)
  const blob = (x, y, w, h, a) => {
    s.save()
    s.translate(x, y)
    s.scale(w, h)
    const q = s.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, 'rgba(255,255,255,' + a + ')')
    q.addColorStop(0.45, 'rgba(255,255,255,' + a * 0.72 + ')')
    q.addColorStop(1, 'rgba(255,255,255,0)')
    s.fillStyle = q
    s.fillRect(-1, -1, 2, 2)
    s.restore()
  }
  blob(64, 80, 50, 76, 0.75)
  blob(64, 84, 36, 58, 0.8)
  for (const i of sides) for (const j of sides) blob(64 + i * 35, 80 + j * 34, 17, 24, 0.95)
  return (maps = { marks, brush, sky, shade: new T.CanvasTexture(s.canvas) })
}
// ---- One kart as buffers ----
const built = {}
const model = (id, fine) => finishBuild(shape(id, fine))
// The karts of the rivals ahead of time, in bites
export function* models(ids, fine = false) {
  for (const id of ids) {
    yield* shape(id, fine)
    yield
  }
}
function* shape(id, fine) {
  const key = id + (fine ? 'f' : '')
  if (built[key]) return built[key]
  const kit = kits[id],
    b = build(id, fine)
  yield
  settle(b)
  settle(b)
  yield
  const ao = occlusion(b)
  yield
  const wear = worn(b),
    g = new T.BufferGeometry(),
    count = b.xyz.length / 3
  yield
  const set = (name, data, size, Type, scale, norm = true) => {
    const a = new Type(data.length)
    for (let i = 0; i < a.length; i++) a[i] = Math.round(data[i] * scale)
    g.setAttribute(name, new T.BufferAttribute(a, size, norm))
  }
  const nn = [],
    cc = []
  for (const [i, a, c, d, x, y, z] of b.lay || []) {
    ao[i] = ao[a] * x + ao[c] * y + ao[d] * z
    for (let k = 0; k < 2; k++)
      wear[i * 2 + k] = wear[a * 2 + k] * x + wear[c * 2 + k] * y + wear[d * 2 + k] * z
    for (let k = 0; k < 3; k++)
      b.rgb[i * 3 + k] = b.rgb[a * 3 + k] * x + b.rgb[c * 3 + k] * y + b.rgb[d * 3 + k] * z
  }
  for (let i = 0; i < count; i++) {
    v.fromArray(b.norm, i * 3).normalize()
    nn.push(v.x, v.y, v.z, 0)
    cc.push(...[0, 1, 2].map((k) => Math.sqrt(b.rgb[i * 3 + k])), ao[i])
  }
  g.setAttribute('position', new T.Float32BufferAttribute(b.xyz, 3))
  set('normal', nn, 4, Int16Array, 32767)
  set('rgb', cc, 4, Uint8Array, 255)
  set(
    'surf',
    b.surf.map((x, i) => (i % 4 === 2 ? x / 10 : x)),
    4,
    Uint8Array,
    255
  )
  set(
    'rig',
    b.rigs.map((x, i) => (i % 2 ? x * 255 : x)),
    2,
    Uint8Array,
    1,
    false
  )
  set(
    'edge',
    b.edge.map((x) => clamp(x / 2, -1, 1)),
    4,
    Int16Array,
    32767
  )
  set('uv', b.uv, 2, Uint16Array, 65535)
  const ix = [...b.index, ...b.detail]
  g.setIndex(new T.BufferAttribute(new (count > 65535 ? Uint32Array : Uint16Array)(ix), 1))
  g.boundingSphere = new T.Sphere(V(0, 1.1, 0), 3.3)
  weld(g)
  const cast = new T.BufferGeometry()
  for (const k of ['position', 'rig']) cast.setAttribute(k, g.attributes[k])
  cast.setIndex(g.index)
  cast.setDrawRange(0, b.index.length)
  cast.boundingSphere = new T.Sphere(V(0, 0, 0), 7)
  return (built[key] ??= {
    g,
    cast,
    jets: flames(kit, b.glass),
    pose: b.pose,
    low: lowest(b),
    tris: ix.length / 3,
  })
}
// Paint for a kart id, set by the garage. {mode,a,b,c}; see liveries.js
export const dress = []
function painter(own, now) {
  const paint = (s) => {
    own.mode.value = s?.mode || 0
    own.lid.value = s?.lid || 0
    for (const [u, c] of [
      ['coatA', 'a'],
      ['coatB', 'b'],
      ['coatC', 'c'],
      ['lidA', 'la'],
      ['lidB', 'lb'],
      ['lidC', 'lc'],
    ])
      if (s?.[c] !== undefined) own[u].value.set(s[c])
  }
  paint(now)
  return paint
}

// ---- Jets, lamp halos and glass: one additive mesh ----
function flames(kit, glass) {
  const pos = [],
    data = [],
    ix = []
  const add = (p, d) => {
    pos.push(...p)
    data.push(...d)
    return pos.length / 3 - 1
  }
  for (const [ex, ey, ez, r, f] of kit.exits)
    for (const [w, l, kind, z] of [
      [0.7, 1, 0, 0.7 * r],
      [0.3, 0.8, 1, 1.35 * r],
    ]) {
      // sheath from the lip, core from the throat
      const K = r > 0.3 ? 18 : 12,
        J = 7,
        at = pos.length / 3,
        long = l * lerp(0.62, 1.12, clamp((r - 0.15) / 0.3)) // widens a little, then closes: an under-expanded jet
      for (let j = 0; j <= J; j++)
        for (let k = 0; k < K; k++) {
          const s = j / J,
            a = (k / K) * TAU,
            e =
              w *
              r *
              (1 + 0.22 * sin(s * PI)) *
              (1 - s * s * 0.9) *
              (kind ? 1 : 0.62 + 0.38 * Math.min(1, s * 6))
          add([ex + cos(a) * e, ey + sin(a) * e * f, ez + z], [kind, s * long, cos(a), sin(a)])
        }
      for (let j = 0; j < J; j++)
        for (let k = 0; k < K; k++) {
          const a = at + j * K + k,
            b = at + j * K + ((k + 1) % K)
          ix.push(a, b, b + K, a, b + K, a + K)
        }
    }
  const halo = (c, kind, size) => {
    const o = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => add(c, [kind, size, x, y]))
    ix.push(o[0], o[1], o[2], o[0], o[2], o[3])
  }
  for (const c of kit.lamps) halo([c[0], c[1], c[2] - 0.06], 2, 0.42)
  for (const c of kit.heads) halo(c, 3, 0.5)
  if (glass) {
    // the outside of a dome. data carries the way it faces
    const { c, r } = glass,
      K = 22,
      J = 9,
      at = pos.length / 3
    for (let j = 0; j <= J; j++)
      for (let k = 0; k < K; k++) {
        const h = (j / J) * X,
          a = (k / K) * TAU,
          p = [cos(a) * cos(h), sin(h), sin(a) * cos(h)]
        v.set(p[0] / r[0], p[1] / r[1], p[2] / r[2]).normalize()
        add(
          p.map((x, i) => c[i] + x * r[i]),
          [4, v.x, v.y, v.z]
        )
      }
    for (let j = 0; j < J; j++)
      for (let k = 0; k < K; k++) {
        const a = at + j * K + k,
          b = at + j * K + ((k + 1) % K)
        ix.push(a, b, b + K, a, b + K, a + K)
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('data', new T.Float32BufferAttribute(data, 4))
  g.setIndex(ix)
  g.boundingSphere = new T.Sphere(V(0, 0.8, -1), 4.8)
  return g
}
// ---- Shaders ----
const pose = `
  attribute vec2 rig;
  uniform mat4 bones[7];
  uniform vec4 travel;
  uniform float empty;
  mat4 bone(int k){ // constant indices keep older drivers happy
    return k<2?(k==0?bones[0]:bones[1]):k<4?(k==2?bones[2]:bones[3]):k==4?bones[4]:k==5?bones[5]:bones[6];
  }
  vec3 posed(vec3 p,inout vec3 n){
    float w=rig.y/255.;
    // Without a driver, the body, head and legs shrink to a point under the seat. The steering wheel (weight 255) stays
    if(empty>.5&&(rig.x<.5?w>.5:rig.x>1.5&&rig.x<3.5&&(rig.x>2.5||w<.998)))return vec3(0.,.6,-.05);
    if(rig.x<.5)return p;
    if(rig.x<1.5){
      p.y+=w*(p.z<0.?(p.x<0.?travel.x:travel.y):(p.x<0.?travel.z:travel.w));
      return p;
    }
    if(rig.x<2.5){
      n=mix(mat3(bones[0])*n,mat3(bones[1])*n,w);
      return mix(bones[0]*vec4(p,1.),bones[1]*vec4(p,1.),w).xyz;
    }
    mat4 m=bone(int(rig.x+.5)-1);
    n=mat3(m)*n;
    return (m*vec4(p,1.)).xyz;
  }`
const bodyShader = {
  vertexShader: `
    attribute vec4 rgb,surf,edge;
    attribute vec2 worn;
    uniform vec3 sun,ground,key,high,side,from,eye,tail,axle,burn,edgeA,edgeB;
    uniform vec4 head;
    varying vec4 vRgb,vSurf,vEdge;
    varying vec3 vP,vO,vLit,vShine;
    varying vec3 vN,vW;    // not read here: the ghost (view.js) and the karts in the glass of Juniper (juniper-glass.js) paint with them
    varying vec2 vMark,vSky,vWorn;
    varying float vPart;   // 0 body, 1 helmet, 2 wheel
    #include <fog_pars_vertex>
    ${pose}
    void main(){
      vec3 n=normal;
      vO=normal;vP=position;vRgb=rgb;vSurf=surf;vEdge=edge*2.;vMark=uv;vWorn=worn;
      vPart=rig.x>3.5?2.:rig.x>2.5?1.:0.;
      if(vPart>.5&&vPart<1.5)vP=(position-head.xyz)/head.w;
      vec4 w=modelMatrix*vec4(posed(position,n),1.);
      vW=w.xyz;vN=mat3(modelMatrix)*n;
      vec3 N=normalize(vN),E=normalize(cameraPosition-w.xyz),R=reflect(-E,N);
      float ao=rgb.a,open=mix(ao,1.,.30),near=vPart>1.5?.5:clamp(vP.y*.9+.1,0.,1.);
      // The sun, wide enough that no face turns away from it at a stroke
      float s=dot(N,sun);s=max(0.,s*.88+.12);
      vec3 J=tail+axle*clamp(dot(w.xyz-tail,axle),-.6,.6)-w.xyz;float far=dot(J,J);
      vLit=key*s*open*.66+(mix(ground*(.45+.75*near),high*1.55,N.y*.5+.5)+side*max(0.,dot(N,from))*1.1+eye*(.45+.65*max(0.,dot(N,E))))*mix(ao*ao,ao,.4)
        +burn*(max(0.,dot(N,J))/sqrt(far+.01)+.12)*open/(1.+2.6*far);
      float rs=max(0.,dot(R,sun));vShine=key*(.55*pow(rs,20.)+.24*pow(rs,4.))*smoothstep(-.1,.25,dot(N,sun))*open   // a small light in a wide soft one
        +mix(edgeA,edgeB,clamp(dot(N,axle)*.8+.5,0.,1.))*pow(1.-max(0.,dot(N,E)),3.)*clamp(N.y*1.2+.25,0.,1.)*ao*.22;
      // Where the painted sky is read: a ball map, as the machines of the time had it, worked out at the corners
      vec3 mr=(viewMatrix*vec4(R,0.)).xyz;vSky=mr.xy/(2.*sqrt(dot(mr.xy,mr.xy)+(mr.z+1.)*(mr.z+1.))+.001)+.5;
      vec4 mvPosition=viewMatrix*w;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    #define sat(x) clamp(x,0.,1.)
    uniform sampler2D marks,brush,sky;
    uniform vec3 ground,team,wall,key,high,zenith,line,veil,visor;
    uniform float brake,heat,boost,wave,time,spin,fade,mode,lid,grime,lacquer;
    uniform vec3 wasA,wasB,coatA,coatB,coatC,lidA,lidB,lidC;
    varying vec4 vRgb,vSurf,vEdge;
    varying vec3 vP,vO,vLit,vShine;
    varying vec2 vMark,vSky,vWorn;
    varying float vPart;
    #include <fog_pars_fragment>
    void main(){
      vec3 base=vRgb.rgb*vRgb.rgb;
      float gloss=vSurf.x,metal=vSurf.y,kind=floor(vSurf.z*10.+.5),paint=vSurf.w;
      vec3 a=abs(vO);
      bool tyre=vPart>1.5,helm=vPart>.5&&!tyre;
      vec2 q=a.x>a.y&&a.x>a.z?vP.zy:a.y>a.z?vP.zx:vP.xy;
      vec3 stroke=texture2D(brush,tyre?vP.yz*.8:helm?q*1.1:q*.62+vec2(.0,a.y>a.z&&a.y>a.x?.37:0.)).rgb;
      float ink1=0.;
      if(tyre&&paint<.5&&metal<.1&&vMark.x+vMark.y>0.){ // painted tread: broad chevrons with a light edge, and a team stripe on the wall
        float a=abs(vMark.y-.5)*4.,u=vMark.x*15.,fine=fwidth(vMark.x*15.);if(fine>7.)fine=0.;   // the seam where u wraps
        float on=1.-smoothstep(.98,1.02,a),c=fract(u+a*.8);
        float keep=(1.-smoothstep(.35,.9,fine))*(1.-.85*spin);    // blocks melt together at speed instead of strobing
        float cut=smoothstep(.10,.13+fine,c)*(1.-smoothstep(.30-fine,.33,c)),rib=1.-smoothstep(.05,.08,abs(a-.40));
        base*=1.+on*(keep*(1.1*(1.-cut)*smoothstep(.33,.42,c)*(1.-smoothstep(.42,.62,c))-.78*cut)-.6*rib);
        float v=vMark.y,ring=smoothstep(.095,.105,v)*(1.-smoothstep(.155,.165,v));
        base=mix(base,wall*.72+.02,ring*.9);
        base*=1.+.9*(smoothstep(.20,.215,v)*(1.-smoothstep(.235,.25,v)));
      }
      // Another paint job. The baked colour only says which of the kit's two paints a panel has
      bool mark=kind>3.5;                                          // numbers and chips lie on the paint and change with it
      if(mode+lid>.5&&paint>.95&&(kind<.5||mark)){
        vec3 da=base-wasA,db=base-wasB,hp=vP;
        bool first=dot(da,da)<dot(db,db);
        float fz=max(length(fwidth(vP)),.004);
        #define band(x,w) (1.-smoothstep((w)-fz,(w)+fz,abs(x)))
        #define past(x) smoothstep(-fz,fz,x)
        if(helm&&lid>.5){
          vec3 n=hp/vec3(.272,.3,.345);float t,o=atan(abs(n.x),-n.z);   // o: 0 at the back of the head
          base=lidA;
          if(lid<1.5){                                             // Talon: raked claws from the visor back
            t=hp.z+hp.y*.75;
            base=mix(base,lidB,past(-t-.02));
            for(float i=0.;i<3.;i++)base=mix(base,i<.5?lidC:lidB,band(t-.035-i*.062,.022-i*.005)*past(hp.y+.06+i*.03));
          }else if(lid<2.5){                                       // Meridian: a pole-to-pole band and an equator
            base=mix(base,lidB,band(hp.x,.062));base=mix(base,lidC,band(abs(hp.x)-.083,.007));
            base=mix(base,lidB,past(-.085-hp.y));base=mix(base,lidC,band(hp.y+.07,.009));
          }else if(lid<3.5){                                       // Orebreaker: saw teeth around the brow
            t=hp.y-.02-.13*abs(fract(o*1.75)*2.-1.);
            base=mix(lidB,lidA,past(t));base=mix(base,lidC,band(t-.022,.010));
          }else if(lid<4.5){                                       // Compound: facets that shrink towards the brow
            vec2 u=vec2(o*2.9,hp.y*11.);vec2 r=vec2(1.,1.732),e=mod(u,r)-r*.5,f=mod(u-r*.5,r)-r*.5,m=dot(e,e)<dot(f,f)?e:f;m=abs(m);
            float hex=max(dot(m,vec2(.5,.866)),m.x),big=.50*(1.-smoothstep(-.32,.17,hp.z+hp.y*.35)),fh=fz*9.;
            base=mix(base,lidB,(1.-smoothstep(big-fh,big+fh,hex))*step(.03,big));
            base=mix(base,lidC,band(hp.z-.125-hp.y*.2,.008)*past(hp.y-.1));
          }else if(lid<5.5){                                       // Broadside: one half dark, one half light
            t=hp.x-.03-.12*hp.z;
            base=mix(lidA,lidB,past(t));base=mix(base,lidC,band(t,.020));
          }else{                                                   // Contrail: lines that close up towards the tail
            float w=.35+.65*smoothstep(-.36,.15,hp.z);
            t=(hp.y-.10)/w;
            for(float i=0.;i<4.;i++)base=mix(base,i<.5?lidC:lidB,band((t-i*.055)*w,.013*w)*step(hp.z,.12-i*.03));
            base=mix(base,lidB,past(-.13-hp.y));
          }
        }else if(mode>.5){
          base=first?coatA:coatB;
          if(tyre){}
          else if(helm){
            float t=mode<1.5?abs(hp.x)-.07:mode<2.5?hp.z*.9+hp.y*.7-.06:hp.y-.12;
            base=mix(coatA,coatB,mode<1.5?band(t,.035):past(t));
            base=mix(base,coatC,mode<1.5?band(abs(hp.x)-.135,.008):band(t,.016));
          }else if(mode<1.5){                                      // twin stripes over the top, a sill line along the flanks
            float up=smoothstep(.35,.5,abs(vO.y)),x=abs(vP.x),side=1.-up,sill=vP.y-(.60+.05*vP.z);
            base=coatA;
            base=mix(base,coatB,up*band(x-.17,.095)*step(x,.5));
            base=mix(base,coatC,up*band(x-.30,.014));
            base=mix(base,coatB,side*past(-sill));
            base=mix(base,coatC,side*band(sill-.045,.013));
          }else if(mode<2.5){                                      // a raked split, broken into slashes
            float t=vP.z+.62*vP.y+.22*abs(vP.x)-.75;
            base=mix(coatB,coatA,past(t));
            base=mix(base,coatC,band(t+.05,.05));
            base=mix(base,coatB,band(t-.13,.045)+band(t-.29,.028)+band(t-.42,.014));
          }else{                                                   // bare weave, and trim tinted like a hot exhaust
            vec2 w=q*58.;float fine=1.-smoothstep(.25,.8,length(fwidth(w)));
            float over=mod(floor(w.x)+floor(w.y),2.),ply=mix(sin(fract(w.x)*3.1416),sin(fract(w.y)*3.1416),over);
            base=vec3(.013,.015,.018)*(1.+fine*1.7*(ply-.5))+vec3(.007)*over*fine;
            float t=vP.z*.5+vP.y*.9-.72,pd=mark?1.:min(vEdge.y-abs(vEdge.x),vEdge.w-abs(vEdge.z));
            vec3 tinted=mix(mix(coatC,vec3(.45,.16,.5),smoothstep(-.6,.5,vP.z)),vec3(.12,.3,.75),smoothstep(.4,1.9,vP.z));
            base=mix(base,first?tinted:coatC,band(t,.02));
            if(!first)base=mix(base,coatC*.7,1.-smoothstep(.012,.012+fz,pd));
          }
        }
        base=max(base,vec3(.004));
      }
      if(kind>3.5){
        vec3 ink=texture2D(marks,vMark).rgb;
        if(mode>.5&&paint>.95?dot(base,vec3(.3,.59,.11))>.15:kind>4.5)ink=ink.grb;   // light on dark, dark on light
        base=mix(base,vec3(.86,.83,.75),ink.r);
        base=mix(base,vec3(.012),ink.g);
        base=mix(base,team,ink.b);
        ink1=kind>4.5?.8*max(ink.r,ink.g):.7*max(ink.r,ink.g);kind=0.;
      }
      // What a painter would put on: strokes, dark joints, bright worn edges, chips, dirt in the hollows and running down
      if(kind<.5&&gloss<.95){
        float d=min(vEdge.y-abs(vEdge.x),vEdge.w-abs(vEdge.z)),px=max(length(fwidth(vP)),.004),line=min(1.,.022/px);
        bool cut=min(vEdge.y,vEdge.w)<1.95,outer=vWorn.x>.45;
        base*=mix(1.,.74+.52*stroke.r,paint>.6?.42:.9);
        float rim=cut&&outer?1.-smoothstep(.010,.024+px,d):outer||!cut?smoothstep(.34,.60,vWorn.x):0.,lum=dot(base,vec3(.3,.59,.11));
        if(cut&&!outer)base*=1.+paint*line*(.6*(smoothstep(.010,.014+px,d)*(1.-smoothstep(.022,.03+px,d)))-.80*(1.-smoothstep(.008,.008+px,d)));
        rim*=.55+.45*smoothstep(.35,.6,stroke.r);
        base=mix(base,base*1.5+.045+.16*lum,rim*(tyre?.25:.85)*mix(1.,line,.5));
        float bare=smoothstep(.55,.8,stroke.b)*(.10+.9*rim+(helm?0.:.55*smoothstep(1.5,2.7,vP.z)))*paint*(.35+.65*grime)*(helm?.4:1.);   // stone chips where the wind comes from
        base=mix(base,vec3(.20,.175,.16)+.12*rim,bare*min(1.,.03/px+.25));
        float mud=clamp(1.15*vWorn.y+1.05*(1.-smoothstep(.15,1.05,vP.y))+.35*(1.-vRgb.a)-.15,0.,1.)*(tyre||helm?0.:1.);
        mud=smoothstep(.30,.95,mud*.75+stroke.g*(.42+.35*grime)*(1.-.7*step(a.x,a.y)*step(a.z,a.y)))*(paint>.6?.35+.65*grime:.75);
        base=mix(base,base*.28+vec3(.020,.014,.009),mud*.85);
        gloss*=1.-.6*mud;
      }
      vec3 light=vLit;
      if(wave>0.){ // light through ice: a slow web over the body
        vec2 c=vP.xz*2.1;float web=1.-abs(sin(c.x+time*.8+1.4*sin(c.y*.8-time*.5))+sin(c.y*1.2-time*.7+1.2*sin(c.x*.9+time*.6)))*.5;
        light*=1.+wave*(.9*web*web*web-.2);
      }
      // Shade does not only darken a colour, it deepens it: yellow goes to amber, red to wine
      float lit=dot(light,vec3(.3,.59,.11));
      vec3 color=pow(max(base,vec3(.0005)),vec3(1.+.30*(1.-smoothstep(.15,1.1,lit))))*light;
      // One small picture of a sky, laid over whatever shines
      vec3 pic=texture2D(sky,vSky).rgb;
      vec3 env=(line*1.15+zenith+veil*.25)*pic.r+ground*.55*pic.g+(key*.55+veil*.3)*pic.b;
      if(metal>.5&&gloss>.6){env=(line*1.5+zenith)*pic.r*pic.r*1.6+ground*.26*pic.g+key*.95*pic.b;env=mix(env,vec3(.92,1.,1.1)*dot(env,vec3(.3,.59,.11)),.45);}   // polished metal: dark and light side by side
      bool mirror=gloss>.95&&metal<.5;
      if(mirror)env=(line*1.3+zenith)*pic.r*pic.r*1.25+ground*.22*pic.g+key*.75*pic.b;   // a visor is dark, with one clear band and the sun
      float g=mirror?1.:metal>.5?gloss*mix(.9,2.1,smoothstep(.4,.85,gloss)):paint>.6?1.35*gloss*lacquer:gloss>.8?1.:.30*smoothstep(.4,.6,gloss);
      if(gloss>.8&&metal<.5&&paint<.6){env*=pic.r*pic.r*.8+pic.b*.6;color*=.35;}   // smoked glass
      vec3 hue=base/(max(base.r,max(base.g,base.b))+.02);
      vec3 tint=mirror?visor*.80+.12:metal>.5?base*1.15+.10:mix(hue,vec3(1.),.35);
      float keepInk=1.-ink1;
      if(metal>.5)color*=mix(.95,.15,smoothstep(.4,.78,gloss));   // the brighter the metal, the more it is only what it mirrors
      vec3 gleam=env*g+vShine*(mirror?.45:paint>.6?.75*lacquer:metal>.5?mix(.9,.26,smoothstep(.5,.75,gloss)):.18+.3*gloss);
      if(paint>.6&&metal<.5){ // paint mirrors in its own colour and only the brightest core goes white; old lacquer is darker below, and mirrors more
        tint=mix(hue,vec3(1.),.06+.75*smoothstep(.45,1.5,dot(gleam,vec3(.3,.59,.11))));
        color*=mix(.86,.52,smoothstep(1.2,1.7,lacquer));
        gleam*=mix(.30,1.,smoothstep(.01,.22,max(base.r,max(base.g,base.b))));   // black paint keeps its lights small, or it turns grey
      }
      color+=gleam*tint*keepInk*mix(.45,1.,vRgb.a);
      if(kind>.5&&kind<1.5)color=base*1.4;
      if(kind>1.5&&kind<2.5)color=base*(.75+1.5*brake)+vec3(.5,.16,.1)*brake;
      if(kind>2.5&&kind<3.5)color=vec3(.012)+vRgb.r*vRgb.r*mix(mix(vec3(.55,.07,.01),vec3(1.25,.40,.07),heat),vec3(.8,1.3,1.7),boost)*(.35+.65*heat);
      // Hold paint just under the level where post.js would make it glow; lamps and jets may pass it
      float top=kind>.5?1.2:.80;
      // The strongest channel sets the limit for all three, or yellow would bleach to lemon and red to pink
      float peak=max(color.r,max(color.g,color.b)),knee=top-.26;
      if(peak>knee)color*=(knee+.26*(1.-exp(-(peak-knee)/.26)))/peak;
      gl_FragColor=vec4(color,fade);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
}
// The same vertices, slid down the sunbeam onto the road plane. Every fragment
// writes the depth of that plane, worked out from its pixel alone, so where
// triangles overlap the second one fails the LESS test and nothing darkens twice.
const castShader = {
  vertexShader: `
    uniform vec3 beam,at,up;
    flat varying vec3 vPlane;   // 1/w on the road = dot(vPlane, vec3(ndc.xy, 1))
    flat varying vec2 vRange;
    #include <fog_pars_vertex>
    ${pose}
    void main(){
      vec3 n=vec3(0.);
      vec3 p=posed(position,n),w=(modelMatrix*vec4(p,1.)).xyz;
      float h=max(0.,dot(w-at,up));
      // Not true to the sun: high parts slide out only a third as far, so the wing's
      // shadow stays joined to the body's and never trails behind as a loose shape
      w-=up*h+(beam/max(.3,dot(beam,up))-up)*max(0.,h-.68*max(0.,p.y-.75));
      vec4 mvPosition=viewMatrix*vec4(w,1.);
      gl_Position=projectionMatrix*mvPosition;
      vec3 N=mat3(viewMatrix)*up;
      float d=dot(N,(viewMatrix*vec4(at,1.)).xyz);
      vec2 k=N.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      vPlane=vec3(k,dot(k,projectionMatrix[2].xy)-N.z)/d;
      vRange=vec2(projectionMatrix[2][2],projectionMatrix[3][2]);
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform vec2 size;
    uniform float dark,fade;
    flat varying vec3 vPlane;
    flat varying vec2 vRange;
    #include <fog_pars_fragment>
    void main(){
      float q=dot(vPlane,vec3(gl_FragCoord.xy/size*2.-1.,1.));
      gl_FragDepth=clamp(.5-.5*vRange.x+.5*vRange.y*q,0.,1.);
      float a=dark*fade;
      #ifdef USE_FOG
        a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
      #endif
      gl_FragColor=vec4(.004,.004,.006,a);
    }`,
}
const jetShader = {
  vertexShader: `
    attribute vec4 data;
    uniform float reach,brake,boost;
    varying vec4 vData;
    varying float vFace;
    varying vec2 vSky;
    #include <fog_pars_vertex>
    void main(){
      vData=data;vSky=vec2(.5);
      vec3 p=position;
      if(data.x<1.5)p.z-=data.y*reach;
      vec4 mvPosition=modelViewMatrix*vec4(p,1.);
      if(data.x>3.5){
        vec3 n=normalize(mat3(modelViewMatrix)*data.yzw);vSky=n.xy*.46+.5;vFace=1.-abs(dot(n,normalize(mvPosition.xyz)));
      }else{
        vFace=abs(dot(normalize(mat3(modelViewMatrix)*vec3(data.zw,-.15)),normalize(mvPosition.xyz)));
        if(data.x<1.5)vFace=mix(vFace,mix(data.x<.5?.12:.45,.9,boost),smoothstep(.55,.92,abs(dot(normalize(mat3(modelViewMatrix)*vec3(0.,0.,1.)),normalize(mvPosition.xyz)))));   // straight from behind a flame is one bright disc, not a cone with sides
        if(data.x>2.5)vFace=smoothstep(.1,.7,dot(normalize(mat3(modelViewMatrix)*vec3(0.,0.,1.)),normalize(-mvPosition.xyz)));   // headlamps shine forward only
        if(data.x>1.5){mvPosition.xy+=data.zw*data.y*(.6+.4*brake);mvPosition.z+=.25;}
      }
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform sampler2D sky;
    uniform vec3 line,key;
    uniform float power,boost,brake,time,lamp,fade;
    varying vec4 vData;
    varying float vFace;
    varying vec2 vSky;
    #include <fog_pars_fragment>
    void main(){
      vec3 c;
      if(vData.x>3.5){
        vec3 pic=texture2D(sky,vSky).rgb;
        c=line*(.01+.34*vFace*vFace*vFace*vFace)+line*.10*pic.r*pic.r+key*.16*pic.b;
      }else if(vData.x>2.5){
        float r=max(0.,1.-length(vData.zw));
        c=vec3(.75,.9,1.)*(r*r*r*.32+pow(r,14.)*.7)*lamp*vFace;
      }else if(vData.x>1.5){
        float r=max(0.,1.-length(vData.zw));
        c=vec3(1.,.09,.03)*r*r*(.15+.45*brake);
      }else{
        float s=vData.y,core=vData.x;
        float diamond=.72+.28*cos(s*30.-1.2);
        c=mix(vec3(.10,.42,1.),vec3(.75,1.05,1.25),max(core,.35*boost))
          *pow(vFace,mix(1.6,2.6,core))*pow(max(0.,1.-s),1.4)*smoothstep(0.,mix(.06,.2,core),s)
          *mix(.42,.95*boost+.04,core)*diamond*power;
        c+=vec3(1.,.30,.05)*exp(-s*9.)*.3*power*(1.-boost)*vFace*smoothstep(0.,.1,s);
      }
      c*=fade*fade*fade;                                        // flames are far brighter than white: they must dim faster to go with the kart
      #ifdef USE_FOG
        c*=1.-smoothstep(fogNear,fogFar,vFogDepth);
      #endif
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
}
// Shadows fall from a steeper sun, so a raised wing never lands clear of the kart
const BEAM = V(-0.42, 0.9, 0.25).normalize()
const rockLight = new T.Color(0.24, 0.215, 0.19),
  m3 = new T.Vector3()
const m1 = new T.Matrix4(),
  m2 = new T.Matrix4(),
  euler = new T.Euler(),
  quat = new T.Quaternion(),
  one = V(1, 1, 1)
// Rotation about a fixed point
const about = (out, p, x, y, z) =>
  out
    .makeRotationFromEuler(euler.set(x, y, z, 'YXZ'))
    .setPosition(0, 0, 0)
    .multiply(m2.makeTranslation(-p.x, -p.y, -p.z))
    .premultiply(m2.makeTranslation(p.x, p.y, p.z))

// ---- Light by course ----
// key: the sun, high: open sky from above, bounce: ground from below, side+from: the big second source (Jupiter, lava),
// zenith and line: what glossy paint reflects, edge: rim, left and right of the kart, eye: fill from the camera,
// veil: what hangs in the reflected sky, wave: caustics, shade: strength of the cast shadow. A row lists only what differs from the studio light.
const studio = {
  sun: [-0.7, 0.62, 0.42],
  key: [1.75, 1.62, 1.46],
  high: [0.17, 0.19, 0.24],
  side: [0.2, 0.155, 0.12],
  from: [0.2, 0.25, -1],
  zenith: [0.035, 0.045, 0.07],
  line: [0.42, 0.36, 0.3],
  edge: [
    [1.1, 1, 0.92],
    [1.1, 1, 0.92],
  ],
  eye: [0.2, 0.19, 0.18],
  veil: [0.17, 0.19, 0.25],
  wave: 0,
  shade: 1,
}
const worlds = [
  {
    key: [1.9, 1.52, 1.18],
    high: [0.17, 0.14, 0.16],
    bounce: [0.62, 0.25, 0.08],
    line: [0.62, 0.33, 0.16],
    edge: [
      [1.4, 0.85, 0.5],
      [1.4, 0.85, 0.5],
    ],
    eye: [0.23, 0.175, 0.13],
    veil: [0.34, 0.17, 0.1],
  },
  {
    key: [1.58, 1.66, 1.74],
    high: [0.17, 0.27, 0.42],
    bounce: [0.34, 0.52, 0.68],
    side: [0.17, 0.17, 0.18],
    zenith: [0.05, 0.1, 0.16],
    line: [0.42, 0.58, 0.74],
    edge: [
      [0.85, 1.15, 1.5],
      [0.85, 1.15, 1.5],
    ],
    eye: [0.16, 0.2, 0.25],
    veil: [0.22, 0.36, 0.52],
  },
  {
    key: [1.52, 1.52, 1.5],
    high: [0.07, 0.26, 0.25],
    bounce: [0.18, 0.22, 0.26],
    zenith: [0.03, 0.17, 0.15],
    line: [0.2, 0.52, 0.48],
    edge: [
      [0.4, 2.9, 2.3],
      [2.2, 0.8, 3.6],
    ],
    eye: [0.16, 0.2, 0.2],
    veil: [0.1, 0.85, 0.62],
  },
  {
    sun: [-0.86, 0.3, 0.41],
    key: [2.05, 1.24, 1.18],
    high: [0.1, 0.17, 0.44],
    bounce: [0.18, 0.17, 0.3],
    side: [0.09, 0.13, 0.32],
    line: [0.6, 0.32, 0.42],
    edge: [
      [1.9, 0.95, 1.1],
      [0.6, 0.85, 2.0],
    ],
    eye: [0.17, 0.16, 0.23],
    veil: [0.36, 0.2, 0.42],
  },
  {
    sun: [-0.25, 0.95, 0.15],
    key: [0.62, 1.42, 1.4],
    high: [0.06, 0.26, 0.3],
    bounce: [0.03, 0.12, 0.14],
    side: [0.03, 0.14, 0.17],
    zenith: [0.04, 0.19, 0.22],
    line: [0.07, 0.34, 0.37],
    edge: [
      [0.35, 1.4, 1.4],
      [0.35, 1.4, 1.4],
    ],
    eye: [0.1, 0.2, 0.21],
    veil: [0.16, 0.85, 0.92],
    wave: 0.9,
    shade: 0.55,
  },
  {
    key: [1.75, 1.6, 1.4],
    high: [0.085, 0.115, 0.2],
    bounce: [0.42, 0.14, 0.04],
    side: [2.0, 0.76, 0.24],
    zenith: [0.02, 0.025, 0.045],
    line: [0.36, 0.15, 0.06],
    edge: [
      [0.42, 0.45, 0.62],
      [0.42, 0.45, 0.62],
    ],
    eye: [0.125, 0.135, 0.175],
    veil: [0.1, 0.045, 0.03],
    shade: 0.3,
  },
  {
    sun: [-0.74, 0.6, -0.12],
    key: [2.0, 1.82, 1.62],
    high: [0.08, 0.085, 0.12],
    bounce: [0.24, 0.17, 0.12],
    side: [0.8, 0.5, 0.27],
    from: [0.21, 0.12, -0.98],
    line: [0.55, 0.38, 0.24],
    edge: [
      [1.3, 1.0, 0.75],
      [1.3, 1.0, 0.75],
    ],
    eye: [0.21, 0.18, 0.155],
    veil: [0.17, 0.13, 0.1],
  },
]
const lightOf = (c) => (c ? { ...studio, ...worlds[c.id], ...c.data.light } : studio)
// Lava tube: [metres, lava on the left, on the right, open sky], after FLOW and TRENCH in bonus.js
const TUBE = [
  [0, 0, 1, 0],
  [46, 0, 1, 0],
  [62, 0, 0.15, 0.3],
  [76, 0, 0, 1],
  [166, 0, 0, 1],
  [180, 0, 0.1, 0.3],
  [200, 0, 1, 0],
  [350, 0, 1, 0],
  [372, 1, 0.8, 0],
  [540, 0.9, 0.75, 0],
  [572, 0.4, 0.4, 0],
  [630, 0.4, 0.4, 0],
  [655, 0.9, 0, 0],
  [895, 0.9, 0, 0],
  [930, 1, 0, 0],
  [1045, 1, 0, 0],
  [1072, 0, 1, 0],
]
const SHAFTS = [
  [232, 1, 8.5],
  [440, 2, 8],
  [1112, -1, 9.5],
] // sun patches under the skylights: s, side, radius
const ease = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
function tube(s, len, out) {
  let i = TUBE.length - 1
  while (TUBE[i][0] > s) i--
  const a = TUBE[i],
    b = TUBE[i + 1] ?? [len, ...TUBE[0].slice(1)],
    k = ease(a[0], b[0], s)
  for (let j = 0; j < 3; j++) out[j] = lerp(a[j + 1], b[j + 1], k)
}

// Where a driver looks, as a turn of the head: at a kart alongside, now and then back at one close behind.
// Every kart in a scene keeps a place in scene.userData.pack, so nobody has to be told about the others.
function glance(pack, me, t, right) {
  let best = 30,
    yaw = 0
  for (const o of pack) {
    if (o === me || !o.root.visible || !o.shade.visible) continue // a ghost has no shadow and is not worth a look
    const dx = o.root.position.x - me.root.position.x,
      dz = o.root.position.z - me.root.position.z
    if (dx * dx + dz * dz > 144) continue
    const x = dx * right.x + dz * right.z,
      z = dz * right.x - dx * right.z,
      back = z < -3.4
    if (abs(x) > (back ? 3.6 : 6) || z > 4 || (back && (t * 0.31 + me.id * 0.37) % 1 > 0.2)) continue
    const d = abs(x) + (back ? 6 : abs(z))
    if (d > best) continue
    best = d
    yaw = clamp(Math.atan2(x, z), -1.15, 1.15) * (back ? 1 : 0.8)
  }
  return yaw
}

// {empty:true} leaves the driver out, for the podium. fine: all corners, for the first kart of a scene,
// the garage and the podium. Rivals make do with half
export function makeKart(
  parent,
  id = 0,
  { empty = false, fine = empty || !parent.isScene || !parent.userData.pack?.length } = {}
) {
  const { marks, brush, sky: picture, shade: foot } = maps || paintMaps(),
    { g, cast, jets, pose: man, low } = model(id, fine),
    kit = kits[id]
  const HIP = V(...man.hip),
    NECK = V(...man.neck),
    COLUMN = V(...man.column),
    tilt = new T.Matrix4().makeRotationX(man.tilt),
    untilt = tilt.clone().invert()
  const root = group(parent),
    body = group(root)
  // Take dust and bounce colour from the course, through its fog
  const sky = (parent.fog?.color ?? new T.Color(0x71372f)).clone()
  sky.multiplyScalar(0.22 / Math.max(0.02, sky.r * 0.3 + sky.g * 0.6 + sky.b * 0.1))
  const course = parent.userData.course,
    lit = lightOf(course),
    vec = (a) => ({ value: V(...a) })
  const ground = lit.bounce ? new T.Color(...lit.bounce) : new T.Color(0.24, 0.215, 0.19).lerp(sky, 0.3)
  const bones = Array.from({ length: 7 }, () => new T.Matrix4())
  const own = {
    bones: { value: bones },
    travel: { value: new T.Vector4() },
    beam: { value: BEAM.clone() },
    ground: { value: ground },
    sky: { value: picture },
    head: { value: new T.Vector4(...man.head, kit.seat.head) },
    team: { value: new T.Color(kit.a) },
    wall: { value: new T.Color(kit.wall ?? kit.a) },
    marks: { value: marks },
    brush: { value: brush },
    brake: { value: 0 },
    heat: { value: 0 },
    boost: { value: 0 },
    at: { value: V() },
    up: { value: V(0, 1, 0) },
    dark: { value: 0.6 },
    size: { value: new T.Vector2(1, 1) },
    reach: { value: 0.4 },
    power: { value: 0 },
    time: { value: 0 },
    sun: vec(lit.sun),
    key: vec(lit.key),
    high: vec(lit.high),
    side: vec(lit.side),
    from: vec(lit.from),
    zenith: vec(lit.zenith),
    line: vec(lit.line),
    edgeA: vec(lit.edge[0]),
    edgeB: vec(lit.edge[1]),
    eye: vec(lit.eye),
    veil: vec(lit.veil),
    jove: vec(lit.from.map((x, i) => (i === 1 ? x * 0.5 : x))),
    visor: { value: new T.Color(kits[id].visor) },
    mode: { value: 0 },
    grime: { value: kit.grime ?? 0.6 },
    lacquer: { value: kit.lacquer ?? 1 },
    wasA: { value: new T.Color(kits[id].a) },
    wasB: { value: new T.Color(kits[id].b) },
    coatA: { value: new T.Color() },
    coatB: { value: new T.Color() },
    coatC: { value: new T.Color() },
    lid: { value: 0 },
    lidA: { value: new T.Color() },
    lidB: { value: new T.Color() },
    lidC: { value: new T.Color() },
    spin: { value: 0 },
    lamp: { value: 0 },
    fade: { value: 1 },
    empty: { value: empty ? 1 : 0 },
    wave: { value: lit.wave },
    tail: { value: V() },
    axle: { value: V(1, 0, 0) },
    burn: { value: V() },
  }
  const iceLight = [1, 2].includes(course?.id) ? parent.userData.iceLight : null
  if (iceLight) own.sun.value.set(...iceLight.sun)
  own.sun.value.normalize()
  own.from.value.normalize()
  own.jove.value.normalize()
  const make = (shader, o) => {
    const m = new T.ShaderMaterial({ ...shader, fog: true, ...o })
    m.uniforms = { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...own }
    return m
  }
  const mesh = new T.Mesh(g, make(bodyShader))
  const sunShadow = new T.Object3D() // the shape on the road is all in shade.js; graphics.js still asks for this one
  const jet = new T.Mesh(
    jets,
    make(jetShader, {
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    })
  )
  jet.renderOrder = 1
  // Before a see-through kart is painted, its shape goes into the depth buffer alone: one sees through the kart, never into it.
  // The transparent flag only picks the draw list, so nothing is compiled when a kart starts to fade.
  const mask = new T.Mesh(
    g,
    make(
      { vertexShader: bodyShader.vertexShader, fragmentShader: 'void main(){gl_FragColor=vec4(0.);}' },
      {
        transparent: true,
        colorWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 2,
      }
    )
  )
  mask.renderOrder = 0.4
  let warm = 3
  body.add(mesh, sunShadow, jet, mask)
  own.noon = BEAM
  const shade = kartShade(parent, id, cast, own)
  const at = own.at.value,
    up = own.up.value,
    travel = own.travel.value,
    fwd = V(),
    right = V()
  let last,
    was = 0,
    push = 0,
    turn = 0,
    stop = 0,
    where,
    day = 1,
    look = 0,
    nod = 0,
    nods = 0,
    tip = 0,
    tips = 0,
    hold = 0
  const pack = (parent.userData.pack ??= []),
    me = { root, id, shade }
  pack.push(me)
  const flow = [0, 0, 0]
  // What changes along the lap: ramps under the shadow, and in the lava tube which side the lava is on
  function place() {
    const { x, z } = root.position
    let q = course.project(x, z, where)
    if (q.d > 14) q = course.project(x, z)
    where = q.s
    const L = course.len,
      s = ((q.s % L) + L) % L
    for (const j of course.jumps) {
      const d = s - j.s - L * Math.round((s - j.s) / L)
      if (d < -9.4 || d > 0 || abs(q.side - j.x) > 3) continue
      // Wheels at 2.4 m either way; the ramp climbs .15 per metre over its last seven
      const h = (d) => Math.max(0, 7 + d) * 0.15,
        back = h(d - 2.4),
        front = h(d + 2.4)
      shade.position.y += (back + front) / 2 + 0.08
      up.addScaledVector(fwd.set(Math.sin(q.a), 0, -Math.cos(q.a)), -(front - back) / 4.8).normalize()
    }
    if (iceLight) {
      const shade = iceLight.cover(x, root.position.y + 1, z)
      own.key.value.set(...lit.key).multiplyScalar(1 - 0.76 * shade)
      own.dark.value *= 1 - 0.64 * shade
    }
    if (course.id === 3) {
      struck(own, root.position, lit)
      root.position.y += hop(root.position.x, root.position.z)
    }
    if (course.id !== 5) return
    tube(s, L, flow)
    const [l, r] = flow,
      sum = Math.max(l, r) + 0.35 * Math.min(l, r)
    day = flow[2]
    for (const [a, o, R] of SHAFTS)
      day = Math.max(day, 1 - ease(R - 1.5, R + 1.5, Math.hypot(s - a, q.side - o)))
    own.key.value.set(...lit.key).multiplyScalar(day)
    own.high.value.set(...lit.high).lerp(m3.set(...studio.high), day)
    const flick = 1 + 0.05 * sin(last * 5.1) + 0.04 * sin(last * 8.3 + 1)
    own.side.value.set(...lit.side).multiplyScalar(sum * flick)
    own.from.value.set(Math.cos(q.a) * (r - l), -0.32, Math.sin(q.a) * (r - l)).normalize()
    own.jove.value.copy(own.from.value).setY(0.12).normalize()
    ground
      .setRGB(...lit.bounce)
      .multiplyScalar(0.45 + 0.55 * sum)
      .lerp(rockLight, day * 0.8)
  }
  // ride: how the race has the kart on its springs, all fields optional, wheels in the order front left, front right, rear left, rear right.
  //   pitch  rad, + nose down    lean  rad, + to the kart's right    heave  m, + up, in place of spring
  //   wheel  4 x m, the ground under each wheel above the plane the kart stands on    spin  4 x rad, how far each wheel has turned
  // twist: rad, how far a hit has turned the kart away from where it drives, + to the right. The driver keeps looking down the road.
  // kit.soft is how soft a kart is sprung: it takes more or less of pitch and lean. A body that would reach the road is lifted onto it.
  // Without ride the body moves by what can be seen from outside: it dives on the brake, squats on the gas and is pressed outwards in a bend.
  function animate(
    t,
    steer,
    roll,
    speed,
    boost,
    air,
    title = false,
    spring = 0,
    strike = 0,
    ride,
    twist = 0
  ) {
    const dt = clamp(t - (last ?? t), 0, 0.1)
    last = t
    if (dt > 0) {
      // acceleration in m/s2, for squat, dive and the brake lamps
      const a = clamp(((speed - was) * 40) / dt, -34, 30)
      was = speed
      push += (a - push) * Math.min(1, dt * 9)
      stop += ((push < -15 || speed < -0.02 ? 1 : 0) - stop) * Math.min(1, dt * 22)
      turn += (steer - turn) * Math.min(1, dt * 7)
    } else if (title) turn = steer
    const v = abs(speed)
    if (!title)
      for (let n = Math.ceil(dt * 120), h = dt / n; n > 0; n--) {
        // two springs, a little underdamped: heavy, but not a boat
        nods += ((-push * 0.0021 - (boost ? 0.02 : 0) - nod) * 190 - nods * 13) * h
        nod += nods * h
        tips += ((turn * Math.min(1, v) * 0.07 - tip) * 170 - tips * 13) * h
        tip += tips * h
      }
    // Eyes on the road while the kart turns under him; past a shoulder's reach he lets go and finds it again on the other side
    const off = Math.atan2(sin(twist), cos(twist)),
      far = clamp((2.5 - abs(off)) / 0.7)
    hold += (clamp(off * 0.9, -1.15, 1.15) * far - hold) * Math.min(1, dt * 14)
    body.position.y = 0.007 * sin(t * 17) * v + (ride?.heave ?? spring)
    body.rotation.z = title ? -steer * 0.075 : (ride?.lean ?? tip) * (kit.soft ?? 1)
    body.rotation.x = title ? -push * 0.0011 : (ride?.pitch ?? nod) * (kit.soft ?? 1)
    if (!title) {
      const sx = sin(body.rotation.x),
        cx = cos(body.rotation.x),
        sz = sin(body.rotation.z),
        cz = cos(body.rotation.z)
      let gap = 9
      for (const [x, y, z] of low) gap = Math.min(gap, (x * sz + y * cz) * cx - z * sx)
      body.position.y = Math.max(body.position.y, 0.05 - gap)
    }
    body.updateMatrix()
    // Torso and head lean into the bend against the roll; the eyes lead the wheel
    if (!title)
      look +=
        (glance(pack, me, t, right.set(1, 0, 0).applyQuaternion(root.quaternion)) - look) *
        Math.min(1, dt * 6)
    about(
      bones[0],
      HIP,
      -push * 0.0026 + 0.13 * abs(strike),
      look * 0.12,
      turn * 0.125 + 0.004 * sin(t * 23) * v + 0.23 * strike
    )
    bones[1]
      .copy(tilt)
      .multiply(m1.makeRotationZ(-steer * 0.95))
      .multiply(untilt)
      .setPosition(0, 0, 0)
    bones[1]
      .multiply(m2.makeTranslation(-COLUMN.x, -COLUMN.y, -COLUMN.z))
      .premultiply(m2.makeTranslation(COLUMN.x, COLUMN.y, COLUMN.z))
    about(
      bones[2],
      NECK,
      -push * 0.0025 + 0.006 * sin(t * 19) * v + 0.09 * abs(strike),
      title ? 0.2 + 0.05 * sin(t * 1.1) : clamp(steer * 0.36 + look + hold, -1.25, 1.25),
      turn * 0.13 + 0.14 * strike
    ).premultiply(bones[0])
    m1.copy(body.matrix).invert()
    HUBS.forEach(([side, z], k) => {
      const front = z > 0,
        rest = (front ? kit.front.R : kit.rear.R) + 0.01
      const y =
        rest +
        (ride?.wheel ? ride.wheel[3 - k] : 0) -
        air * 0.12 +
        0.013 * sin(t * (27 + k * 3) + k * 2) * v * (1 - air)
      quat.setFromEuler(
        euler.set(
          ride?.spin ? ride.spin[3 - k] : (roll * 0.54) / (rest - 0.01),
          front ? steer * 0.41 * (kit.steer ?? 1) : 0,
          -side * air * 0.1,
          'YXZ'
        )
      )
      const hub = bones[3 + k].compose(fwd.set(side * 1.31, y, z), quat, one).premultiply(m1).elements
      travel.setComponent(k, hub[13] - rest)
    })
    own.brake.value = stop
    own.dark.value =
      (0.64 * lerp(lit.shade, 1, course?.id === 5 ? day : 0)) /
      (1 + 0.45 * Math.max(0, root.position.y - shade.position.y + (title ? 0 : 0.078)))
    const fire = boost ? 1 : clamp(v * 0.62 + (push > 2 ? 0.3 : 0))
    own.heat.value = title ? 0.35 : lerp(0.18, boost ? 1 : 0.75, fire)
    own.boost.value += ((boost ? 1 : 0) - own.boost.value) * (title ? 1 : Math.min(1, dt * 14))
    own.time.value = t
    own.spin.value = clamp(v * 2.2 - 0.4)
    own.lamp.value = title === true ? 0 : 1
    own.power.value = title ? 0 : (boost ? 0.62 : 0.5 * fire) * (0.92 + 0.08 * sin(t * 71))
    own.reach.value = (boost ? 1.15 : 0.22 + 0.55 * fire) * (0.93 + 0.07 * sin(t * 69 + id))
    // Shade follows the heading; its normal is the road's
    if (mesh.material.uniforms.fade === own.fade) {
      // a ghost has a finish of its own
      const thin = own.fade.value < 0.995
      mesh.material.transparent = thin
      mesh.renderOrder = thin ? 0.5 : 0
      mask.visible = thin || warm-- > 0
    }
    shade.material.color.set(0x030304)
    if (!title) shade.material.opacity *= own.fade.value // view.js sets it afresh every frame
    up.set(0, 0, 1).applyQuaternion(shade.quaternion)
    if (course && !title) place()
    fwd.set(0, 0, -1).applyQuaternion(root.quaternion)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    right.crossVectors(fwd, up)
    shade.quaternion.setFromRotationMatrix(m1.makeBasis(right, fwd, up))
    at.copy(shade.position)
    shade.lift(root.position.y - at.y + (title ? 0 : 0.078))
    own.axle.value.set(1, 0, 0).applyQuaternion(root.quaternion)
    own.tail.value.set(0, 0.8, -2.55).applyQuaternion(root.quaternion).add(root.position)
    const b = own.boost.value,
      p = own.power.value * (1 + 3.6 * b)
    own.burn.value.set(lerp(1.5, 0.35, b) * p, lerp(0.55, 1.25, b) * p, lerp(0.12, 2.0, b) * p)
  }
  return {
    root,
    shade,
    sunShadow,
    animate,
    body,
    exits: kit.exits,
    tow: kit.tow,
    // Where a point of the kart (across, up, along) is in the world when the race has it at p: rolled and pitched as it is drawn
    spot: (q, p, out = new T.Vector3()) =>
      out.set(q[0], q[1], q[2]).applyEuler(body.rotation).add(body.position).applyEuler(root.rotation).add(p),
    paint: painter(own, dress[id]),
    uniforms: own,
  } // uniforms.fade: 1 solid, 0 gone, with its shadow and flames
}
