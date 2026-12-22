// Small pictures of the worlds for the menus: the four moons, Jupiter and the cylinder, baked and lit like those the career flies past.
//   globe(id)               the <img> for a course. A bonus run shows the world it belongs to
//   paintGlobes(gl,idle)    once, from the title on: one picture at a time, only while idle() says so. Until then a dark disc stands there
import * as T from 'three'
import { Voyage, GROUND, painter } from './voyage.js'
import { buildStation } from './station.js'
import { makeCanvas } from './mesh.js'
import { JUNIPER } from './course.js'
const WORLD = { 0: 1, 1: 2, 2: 3, 3: 4, 4: 2, 5: 1, 6: 'jupiter', [JUNIPER]: 'station' },
  N = 320,
  ready = new Map()
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const TURN = { 1: 2.25, 2: 0.9, 3: 0.3, 4: 1, jupiter: 2.5 } // the side with the most to see
export const globe = (id) => {
  const w = WORLD[id]
  return (
    '<img class="globe' +
    (ready.has(w) ? '' : ' wait') +
    '" data-globe="' +
    w +
    '" alt="" src="' +
    (ready.get(w) ?? BLANK) +
    '">'
  )
}
export async function paintGlobes(gl, idle) {
  if (paintGlobes.on) return
  paintGlobes.on = true
  const v = new Voyage(gl),
    sun = new T.Vector3(-0.62, 0.42, 0.66).normalize(),
    jove = { value: new T.Vector3(1, -0.3, -0.2).normalize() },
    cam = new T.PerspectiveCamera(20, 1, 0.1, 60)
  const rt = new T.WebGLRenderTarget(N, N, { samples: 4 }),
    rest = (ms) => new Promise((r) => setTimeout(r, ms)),
    wait = async () => {
      do await rest(60)
      while (!idle())
    }
  v.jove = jove
  v.shine = { value: 0.25 }
  await wait()
  // The shader for the ground is long. It compiles in the background, held here so that every bake finds it
  const hold = painter(GROUND, v.dress(1, 0)),
    first = new T.Scene(),
    was = gl.getRenderTarget()
  first.add(new T.Mesh(new T.PlaneGeometry(2, 2), hold))
  gl.setRenderTarget(rt)
  const compiled = gl.compileAsync(first, cam)
  gl.setRenderTarget(was)
  await compiled
  for (const what of [1, 2, 3, 4, 'station', 'jupiter']) {
    await wait()
    const s = new T.Scene()
    let far = 6.05
    if (what === 'station') {
      const k = buildStation(s, sun, jove)
      k.set({ night: 0.3 })
      k.update(0, 0)
      far = 12.6
    } else if (what === 'jupiter') {
      const m = v.giant(sun)
      m.rotation.set(0.05, TURN[what], 0.09, 'ZXY')
      s.add(m)
    } else {
      const m = v.body(s, what, 1),
        u = m.material.uniforms,
        [skin, bump] = v.ground(what)
      m.rotation.set(0.12, TURN[what], 0)
      m.updateMatrix()
      m.visible = true
      u.skin.value = skin
      u.bump.value = bump
      u.sun.value = sun
      u.spin.value.getNormalMatrix(m.matrix)
    }
    cam.position.set(0, 0, far)
    cam.lookAt(0, 0, 0)
    const old = gl.getRenderTarget(),
      alpha = gl.getClearAlpha(),
      px = new Uint8Array(N * N * 4)
    gl.setRenderTarget(rt)
    gl.setClearAlpha(0)
    gl.clear()
    gl.render(s, cam)
    gl.setRenderTarget(old)
    gl.setClearAlpha(alpha)
    await gl.readRenderTargetPixelsAsync(rt, 0, 0, N, N, px)
    const g = makeCanvas(N, N),
      img = g.createImageData(N, N)
    for (let y = 0; y < N; y++) img.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4)
    g.putImageData(img, 0, 0)
    ready.set(what, g.canvas.toDataURL())
    for (const i of document.querySelectorAll('[data-globe="' + what + '"]')) {
      i.src = ready.get(what)
      i.classList.remove('wait')
    }
    s.traverse((o) => {
      if (o.geometry !== v.sphere) o.geometry?.dispose()
      o.material?.dispose()
    })
  }
  v.sphere.dispose()
  v.dispose()
  hold.dispose()
  rt.dispose()
}
