// A mesh is often written triangle by triangle, every corner by itself, though most corners are the same as their neighbours'. The machine works out each of them again: 100 000 corners cost a quarter of a millisecond.
// weld(g) keeps each different corner once and points at it. What is drawn stays the same to the last bit. Returns how many corners are left
import * as T from 'three'
export function weld(g) {
  const names = Object.keys(g.attributes),
    A = names.map((k) => g.attributes[k]),
    n = A[0]?.count
  if (
    !n ||
    n < 900 ||
    g.isInstancedBufferGeometry ||
    Object.keys(g.morphAttributes).length ||
    A.some((a) => a.count !== n || a.isInterleavedBufferAttribute || a.usage !== T.StaticDrawUsage)
  )
    return n
  const W = A.map((a) => a.itemSize),
    V = A.map((a) =>
      a.array instanceof Float32Array
        ? new Uint32Array(a.array.buffer, a.array.byteOffset, n * a.itemSize)
        : a.array
    ),
    size = 2 << Math.ceil(Math.log2(n)),
    table = new Int32Array(size).fill(-1),
    to = new Uint32Array(n),
    keep = new Uint32Array(n)
  let m = 0
  for (let i = 0; i < n; i++) {
    let h = 2166136261
    for (let k = 0; k < V.length; k++)
      for (let j = 0, o = i * W[k]; j < W[k]; j++) h = Math.imul(h ^ V[k][o + j], 16777619) ^ (h >>> 15)
    h = (h ^ (h >>> 13)) & (size - 1)
    for (; ; h = (h + 1) & (size - 1)) {
      const q = table[h]
      if (q < 0) {
        table[h] = m
        keep[m] = i
        to[i] = m++
        break
      }
      const e = keep[q]
      let same = true
      for (let k = 0; same && k < V.length; k++)
        for (let j = 0, o = i * W[k], r = e * W[k]; j < W[k]; j++)
          if (V[k][o + j] !== V[k][r + j]) {
            same = false
            break
          }
      if (same) {
        to[i] = q
        break
      }
    }
  }
  if (m > 0.9 * n) return n
  g.dispose()
  g.userData.was = n
  names.forEach((k, x) => {
    const a = A[x],
      z = a.itemSize,
      b = new a.array.constructor(m * z)
    for (let i = 0; i < m; i++) for (let j = 0, o = keep[i] * z; j < z; j++) b[i * z + j] = a.array[o + j]
    const N = new T.BufferAttribute(b, z, a.normalized)
    N.gpuType = a.gpuType
    g.setAttribute(k, N)
  })
  const I = g.index?.array,
    c = I ? I.length : n,
    ix = m > 65535 ? new Uint32Array(c) : new Uint16Array(c)
  for (let i = 0; i < c; i++) ix[i] = to[I ? I[i] : i]
  g.setIndex(new T.BufferAttribute(ix, 1))
  return m
}
// The same mesh for a lens far away. Corners at one place that differ in nothing but their light become one with the mean light: the facets melt together, which nobody sees from far, and half to three quarters of the corners go.
// The triangles keep their order, so a run of the one list is the same run of the other. apart: by how much the lights differed, 0..1, on average. null if it is not worth it
export function plain(g) {
  const names = Object.keys(g.attributes),
    light = names.filter((k) => /^(color|glow)$/.test(k)),
    fix = names.filter((k) => !light.includes(k)),
    n = g.attributes.position.count,
    F = fix.map((k) => g.attributes[k]),
    seen = new Map(),
    to = new Uint32Array(n),
    keep = [],
    N = []
  if (!light.length || F.some((a) => !(a.array instanceof Float32Array))) return null
  const all = F.reduce((s, a) => s + a.itemSize, 0),
    V = new Int32Array(n * all)
  let at = 0
  for (const a of F) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < a.itemSize; j++) V[i * all + at + j] = Math.round(a.array[i * a.itemSize + j] * 50)
    at += a.itemSize
  }
  const size = 2 << Math.ceil(Math.log2(n)),
    table = new Int32Array(size).fill(-1)
  let m = 0
  for (let i = 0; i < n; i++) {
    let h = 2166136261
    for (let j = i * all; j < (i + 1) * all; j++) h = Math.imul(h ^ V[j], 16777619) ^ (h >>> 15)
    h = (h ^ (h >>> 13)) & (size - 1)
    for (; ; h = (h + 1) & (size - 1)) {
      const q = table[h]
      if (q < 0) {
        table[h] = m
        keep.push(i)
        N.push(1)
        to[i] = m++
        break
      }
      const e = keep[q] * all,
        o = i * all
      let j = 0
      while (j < all && V[e + j] === V[o + j]) j++
      if (j === all) {
        to[i] = q
        N[q]++
        break
      }
    }
  }
  if (m > 0.72 * n || n - m < 6000) return null
  const out = new T.BufferGeometry()
  let apart = 0
  for (const k of names) {
    const a = g.attributes[k],
      z = a.itemSize,
      A = a.array,
      b = new Float32Array(m * z)
    if (fix.includes(k))
      for (let i = 0; i < m; i++) for (let j = 0; j < z; j++) b[i * z + j] = A[keep[i] * z + j]
    else {
      for (let i = 0; i < n; i++) for (let j = 0; j < z; j++) b[to[i] * z + j] += A[i * z + j] / N[to[i]]
      if (k === 'color') {
        let s = 0
        for (let i = 0; i < n; i++) {
          const o = to[i] * z,
            c = b[o] + b[o + 1] + b[o + 2]
          s += Math.abs(A[i * z] + A[i * z + 1] + A[i * z + 2] - c) / (c + 0.05)
        }
        apart = s / n
      }
    }
    out.setAttribute(k, new T.BufferAttribute(b, z, a.normalized))
  }
  const I = g.index?.array,
    c = I ? I.length : n,
    ix = m > 65535 ? new Uint32Array(c) : new Uint16Array(c)
  for (let i = 0; i < c; i++) ix[i] = to[I ? I[i] : i]
  out.setIndex(new T.BufferAttribute(ix, 1))
  out.userData.apart = apart
  return out
}
