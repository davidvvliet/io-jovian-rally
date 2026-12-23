// A map is a few very large meshes that reach all round it, so nothing of them ever lies outside the picture. tiles() sorts the triangles of each by place, so that every part of the map is one run of its list,
// and before each picture only the runs that are in it are drawn. Where most of a part is in the picture it is drawn as one: a call costs as much as some thousand triangles.
// Parts that are far away come from a second list with fewer corners (weld.js, plain). From how far: the more the light on the facets differs, the further
// The mesh itself stays where it is, with its name, its material and its switch (visible). It only draws nothing itself any more: a few helpers that hang on it do, and share its points
// scene.userData.deep: true leaves out all that is not named cave or lane (cave.js: deep in the bore). For the tests: whole draws everything, fine never takes the second list
import * as T from 'three'
import { weld, plain } from './weld.js'
import { finishBuild } from './mesh.js'
const LEAF = 2500,
  MOST = 0.62 // triangles in the smallest part at most, and the share of a part from which it is drawn as one
const FAR = 48,
  APART = 900,
  LEAST = 9000 // metres, metres for lights that differ by 1, and the corners in the far runs from which a second list is worth its calls
// reach(o,g,i): how far point i of mesh o can be moved by its shader, metres. Triangles for which it says Infinity are always drawn
export const tiles = (scene, reach) => finishBuild(tilesOf(scene, reach))
// The same in bites
export function* tilesOf(scene, reach) {
  const list = [],
    v = new T.Vector3(),
    box = new T.Box3(),
    welded = new Set()
  scene.traverse((o) => {
    const g = o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry
    if (g) welded.add(g)
  })
  for (const g of welded) {
    const n = g.attributes.position?.count
    weld(g)
    if (n > 3000) yield
  }
  scene.traverse((o) => {
    const m = o.material,
      g = o.geometry,
      n = g?.index?.count ?? g?.attributes.position?.count
    if (
      o.isMesh &&
      !o.isInstancedMesh &&
      !Array.isArray(m) &&
      !m.transparent &&
      n > 9000 &&
      !g.groups.length &&
      o.onBeforeRender === T.Object3D.prototype.onBeforeRender &&
      (m.isMeshBasicMaterial || g.attributes.bone) &&
      g.drawRange.count === Infinity &&
      !o.children.length
    )
      list.push(o)
  })
  scene.traverse((o) => {
    if (o.isMesh && o.userData.own && o.geometry.attributes.aGap && !list.includes(o)) {
      o.geometry.computeBoundingSphere()
      o.geometry.boundingSphere.radius += 7
      o.frustumCulled = true
    }
  }) // the faces of the faults
  const all = []
  for (const o of list) {
    all.push(
      (() => {
        const g = o.geometry,
          P = g.attributes.position,
          I = g.index?.array,
          N = (I ? I.length : P.count) / 3,
          at = I ? (i) => I[i] : (i) => i,
          C = new Float32Array(N * 2),
          free = [],
          rest = [],
          R = new Float32Array(P.count),
          X = P.count > 65535 ? new Uint32Array(N * 3) : new Uint16Array(N * 3)
        let end = 0
        for (let i = 0; i < P.count; i++) R[i] = reach(o, g, i)
        for (let t = 0; t < N; t++) {
          let x = 0,
            z = 0,
            far = false
          for (let j = 0; j < 3; j++) {
            const i = at(t * 3 + j)
            x += P.getX(i)
            z += P.getZ(i)
            if (R[i] === Infinity) far = true
          }
          C[t * 2] = x
          C[t * 2 + 1] = z
          ;(far ? free : rest).push(t)
        }
        const put = (L) => {
          for (const t of L.sort((p, q) => p - q)) for (let j = 0; j < 3; j++) X[end++] = at(t * 3 + j)
        }
        const part = (L, start) => {
          const S = new T.Sphere()
          box.makeEmpty()
          let r = 0,
            m = 0
          for (let k = start; k < end; k++) box.expandByPoint(v.fromBufferAttribute(P, X[k]))
          box.getCenter(S.center)
          for (let k = start; k < end; k++) {
            r = Math.max(r, S.center.distanceToSquared(v.fromBufferAttribute(P, X[k])))
            m = Math.max(m, R[X[k]])
          }
          S.radius = Math.sqrt(r) + m
          return { start, count: end - start, ball: S }
        }
        const cut = (L) => {
          const start = end
          if (L.length > LEAF) {
            let a = 1e9,
              b = -1e9,
              c = 1e9,
              d = -1e9
            for (const t of L) {
              const x = C[t * 2],
                z = C[t * 2 + 1]
              a = Math.min(a, x)
              b = Math.max(b, x)
              c = Math.min(c, z)
              d = Math.max(d, z)
            }
            const k = b - a > d - c ? 0 : 1,
              mid = Float32Array.from(L, (t) => C[t * 2 + k]).sort()[L.length >> 1],
              l = [],
              r = []
            for (const t of L) (C[t * 2 + k] < mid ? l : r).push(t)
            if (l.length && r.length) {
              const A = cut(l),
                B = cut(r)
              return { ...part(L, start), parts: [A, B] }
            }
          }
          put(L)
          return part(L, start)
        }
        put(free)
        const always = end,
          root = cut(rest),
          G = new T.BufferGeometry()
        G.attributes = g.attributes
        G.setIndex(new T.BufferAttribute(X, 1))
        const few = plain(G)
        const pool = (S) => {
          const L = []
          L.more = () => {
            const b = new T.BufferGeometry()
            b.attributes = S.attributes
            b.setIndex(S.index)
            b.boundingSphere = root.ball
            const p = new T.Mesh(b, o.material)
            Object.defineProperty(p, 'material', { get: () => o.material, set() {} })
            p.name = o.name
            p.frustumCulled = false
            p.renderOrder = o.renderOrder
            p.userData.piece = true
            p.visible = false
            p.matrixAutoUpdate = false
            o.add(p)
            o.updateWorldMatrix(true, false)
            p.matrixWorld.copy(o.matrixWorld)
            L.push(p)
            return p
          }
          L.more()
          return L
        }
        return {
          o,
          root,
          always,
          near: pool(G),
          far: few && pool(few),
          from: few ? FAR + APART * few.userData.apart : Infinity,
          saves: few ? 1 - few.attributes.position.count / P.count : 0,
          inner: /^(cave|lane)/.test(o.name),
        }
      })()
    )
    yield
  }
  for (const { o } of all) o.layers.disableAll() // until here it was drawn as before
  const cone = new T.Frustum(),
    mat = new T.Matrix4(),
    eye = new T.Vector3(),
    was = scene.onBeforeRender,
    near = { at: [], n: 0 },
    far = { at: [], n: 0 }
  let from = 0
  const add = (L, start, count) => {
    if (!count) return
    const { at, n } = L
    if (n && at[n * 2 - 2] + at[n * 2 - 1] === start) at[n * 2 - 1] += count
    else {
      at[n * 2] = start
      at[n * 2 + 1] = count
      L.n++
    }
  }
  // Goes down the parts. Returns how many corners it took; a part of which most is seen goes as one, unless it reaches from near to far
  const see = (p, L) => {
    if (!cone.intersectsSphere(p.ball)) return 0
    if (!L) {
      const d = eye.distanceTo(p.ball.center)
      if (d - p.ball.radius > from) L = far
      else if (!p.parts || d + p.ball.radius < from) L = near
      else return see(p.parts[0]) + see(p.parts[1])
    }
    if (!p.parts) {
      add(L, p.start, p.count)
      return p.count
    }
    const n = L.n,
      last = n ? L.at[n * 2 - 1] : 0,
      k = see(p.parts[0], L) + see(p.parts[1], L)
    if (k > MOST * p.count && k < p.count) {
      L.n = n
      if (n) L.at[n * 2 - 1] = last
      add(L, p.start, p.count)
      return p.count
    }
    return k
  }
  const show = (L, pool) => {
    for (let i = 0; i < Math.max(L.n, pool.length); i++) {
      const p = pool[i] ?? pool.more()
      if ((p.visible = i < L.n)) p.geometry.setDrawRange(L.at[i * 2], L.at[i * 2 + 1])
    }
  }
  scene.onBeforeRender = (gl, sc, cam, ...a) => {
    was.call(scene, gl, sc, cam, ...a)
    cone.setFromProjectionMatrix(mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    eye.setFromMatrixPosition(cam.matrixWorld)
    const { whole, deep, fine } = scene.userData
    for (const t of all) {
      if (!t.o.visible) continue
      near.n = far.n = 0
      if (whole) add(near, 0, t.root.start + t.root.count)
      else if (!deep || t.inner) {
        from = t.far && !fine ? t.from : Infinity
        add(near, 0, t.always)
        see(t.root)
        if (far.n) {
          let k = 0
          for (let i = 0; i < far.n; i++) k += far.at[i * 2 + 1]
          if (k * t.saves < LEAST && near.n) {
            near.n = far.n = 0
            from = Infinity
            add(near, 0, t.always)
            see(t.root)
          }
        }
      }
      show(near, t.near)
      if (t.far) show(far, t.far)
    }
  }
  return (scene.userData.tiled = all)
}
