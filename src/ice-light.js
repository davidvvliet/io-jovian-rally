import * as T from 'three'
import { lerp } from './mesh.js'
// The sun is fixed on Europa and Ganymede. Flatten the cliff silhouettes along its rays once,
// then give the snow, paved strips and scree the same light-map coordinates.
// Projecting the receivers too makes a shadow follow the bank through a turn.
const iceMaps = []
export function iceLight(geometry, sun, center, title, id = 1) {
  const slot = id * 2 + (title ? 1 : 0)
  if (iceMaps[slot]) return iceMaps[slot]
  const size = title ? 512 : 1024,
    span = title ? 384 : 960
  const dx = sun[0] / sun[1],
    dz = sun[2] / sun[1]
  const ox = title ? 0 : center.x,
    oz = title ? -85 : center.z
  const u = (x, y) => 0.5 + (x - y * dx - ox) / span,
    v = (z, y) => 0.5 + (z - y * dz - oz) / span
  const { position: p } = geometry.attributes,
    ix = geometry.index.array
  const X = new Float32Array(p.count),
    Y = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    X[i] = size * u(p.getX(i), p.getY(i)) - 0.5
    Y[i] = size * v(p.getZ(i), p.getY(i)) - 0.5
  }
  const mask = new Uint8Array(size * size)
  // Sort each triangle top to bottom and fill two sets of horizontal spans.
  for (let i = 0; i < ix.length; i += 3) {
    let a = ix[i],
      b = ix[i + 1],
      c = ix[i + 2]
    if (Y[b] < Y[a]) {
      const t = a
      a = b
      b = t
    }
    if (Y[c] < Y[b]) {
      const t = c
      c = b
      b = t
    }
    if (Y[b] < Y[a]) {
      const t = a
      a = b
      b = t
    }
    const first = Math.max(1, Math.ceil(Y[a])),
      end = Math.min(size - 1, Math.ceil(Y[c]))
    if (end <= first) continue
    const slope = (X[c] - X[a]) / (Y[c] - Y[a])
    for (let y = first; y < end; y++) {
      const l = y < Y[b] ? a : b,
        r = y < Y[b] ? b : c
      const x1 = X[a] + (y - Y[a]) * slope,
        x2 = X[l] + ((y - Y[l]) * (X[r] - X[l])) / (Y[r] - Y[l])
      const start = Math.max(1, Math.ceil(Math.min(x1, x2))),
        stop = Math.min(size - 1, Math.ceil(Math.max(x1, x2)))
      if (start < stop) mask.fill(1, y * size + start, y * size + stop)
    }
  }
  // A little sky light survives under the ice. Filter the silhouette at
  // texel scale before generating mip levels to keep long edges stable.
  const pixels = new Uint8Array(size * size * 4).fill(255)
  const row = new Uint8Array(mask.length)
  for (let j = 1; j < mask.length - 1; j++) row[j] = mask[j - 1] + 2 * mask[j] + mask[j + 1]
  for (let j = size; j < mask.length - size; j++) {
    const sum = row[j - size] + 2 * row[j] + row[j + size]
    if (!sum) continue
    const dark = sum / 16
    pixels[4 * j] = 255 - 154 * dark
    pixels[4 * j + 1] = 255 - 109 * dark
    pixels[4 * j + 2] = 255 - 59 * dark
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.name = 'Cliff shade ' + id
  texture.channel = 1
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  function apply(mesh) {
    const p = mesh.geometry.attributes.position,
      uv = new Float32Array(2 * p.count)
    for (let i = 0; i < p.count; i++) {
      uv[2 * i] = u(p.getX(i), p.getY(i))
      uv[2 * i + 1] = v(p.getZ(i), p.getY(i))
    }
    mesh.geometry.setAttribute('uv1', new T.BufferAttribute(uv, 2))
    const source = mesh.material,
      m = source.clone()
    m.onBeforeCompile = source.onBeforeCompile
    m.customProgramCacheKey = source.customProgramCacheKey
    m.lightMap = texture
    m.lightMapIntensity = Math.PI
    mesh.material = m
  }
  // Bilinear lookup for the moving vehicles. No GPU readback.
  function cover(x, y, z) {
    const a = u(x, y) * size - 0.5,
      b = v(z, y) * size - 0.5
    const i = Math.floor(a),
      j = Math.floor(b),
      q = 4 * (i + j * size)
    if (i < 0 || j < 0 || i >= size - 1 || j >= size - 1) return 0
    const k = q + 4 * size
    const shade = lerp(lerp(pixels[q], pixels[q + 4], a - i), lerp(pixels[k], pixels[k + 4], a - i), b - j)
    return (255 - shade) / 154
  }
  return (iceMaps[slot] = { apply, cover, sun })
}
