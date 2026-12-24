// The big single meshes of the town, sorted into cells, row after row along the axis, so that what lies behind the eye is not drawn. The town is rolled up in the shader, so the renderer's own test cannot know where things are
//   const q=cut(mesh)              sorts its triangles. Null when that is not worth it
//   see(q,eye,e,tx,ty)             every frame. e: the camera's inverse matrix, tx, ty: tangents of half the view
import { TURN, END, roll } from './juniper.js'
const { abs, floor, min, max, hypot } = Math,
  COLS = 6,
  ROWS = 8,
  W = [0, 0, 0]
export function cut(mesh) {
  const g = mesh.geometry,
    I = g.index?.array,
    P = g.attributes.position?.array
  if (!I || I.length < 9000 || mesh.isInstancedMesh) return null
  const n = I.length / 3,
    N = COLS * ROWS,
    key = new Uint8Array(n),
    many = new Uint32Array(N + 1),
    box = Array.from({ length: N }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])
  for (let t = 0; t < n; t++) {
    const a = I[t * 3] * 3,
      b = I[t * 3 + 1] * 3,
      c = I[t * 3 + 2] * 3,
      m = (P[a] + P[b] + P[c]) / 3,
      x = m - TURN * floor(m / TURN),
      z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3
    const k = (key[t] =
        max(0, min(ROWS - 1, floor(((z + END) / (2 * END)) * ROWS))) * COLS +
        min(COLS - 1, floor((x / TURN) * COLS))),
      B = box[k]
    many[k + 1]++
    for (const v of [a, b, c])
      for (let q = 0; q < 3; q++) {
        const w = P[v + q] + (q ? 0 : x - m)
        B[q] = min(B[q], w)
        B[q + 3] = max(B[q + 3], w)
      }
  }
  for (let k = 0; k < N; k++) many[k + 1] += many[k]
  const at = many.slice(),
    J = new I.constructor(I.length)
  for (let t = 0; t < n; t++) {
    const k = at[key[t]]++
    for (let j = 0; j < 3; j++) J[k * 3 + j] = I[t * 3 + j]
  }
  I.set(J)
  g.index.needsUpdate = true
  return {
    mesh,
    many,
    ball: box.map((b) => [
      (b[0] + b[3]) / 2,
      (b[1] + b[4]) / 2,
      (b[2] + b[5]) / 2,
      (hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2) * 1.04,
    ]),
  }
}
export function see({ mesh, many, ball }, eye, e, tx, ty) {
  let a = ball.length,
    b = -1
  for (let k = 0; k < ball.length; k++) {
    if (many[k + 1] === many[k]) continue
    const [bx, by, bz, r] = ball[k]
    roll(bx, by, bz, eye.x, W)
    const x = W[0],
      y = W[1],
      z = W[2],
      d = -(e[2] * x + e[6] * y + e[10] * z + e[14])
    if (
      d < -r ||
      abs(e[0] * x + e[4] * y + e[8] * z + e[12]) > max(0, d) * tx + r * 1.5 ||
      abs(e[1] * x + e[5] * y + e[9] * z + e[13]) > max(0, d) * ty + r * 1.5
    )
      continue
    if (k < a) a = k
    b = k
  }
  mesh.visible = b >= 0
  if (b >= 0) mesh.geometry.setDrawRange(many[a] * 3, (many[b + 1] - many[a]) * 3)
}
