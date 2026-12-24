// THE SAME MAP ONCE MORE. Restart does not build a map that stands there already: what a race has changed in it is put back, and only karts and effects are made anew.
//   remember(course)          -> back()    everything of its rules, as they are before the race is made
//   stand(scene,cars)         -> {scene,own,back()}   the map before karts and effects come. back() takes out what is not of the map and returns it, own: what must not be thrown away with it
//   hold(gl,scene)            the shaders on show stay with the graphics card, whatever happens to their materials
// What an effect changes in the materials of a map it takes back itself, in its dispose()
const shown = (v) => v.isObject3D || v.isMaterial || v.isBufferGeometry || v.isTexture || v.isBufferAttribute
export function remember(course) {
  const L = [],
    seen = new Set([course]),
    Q = [course],
    next = (v) => {
      if (v !== null && typeof v === 'object' && !seen.has(v) && !shown(v)) {
        seen.add(v)
        Q.push(v)
      }
    }
  while (Q.length) {
    const o = Q.pop()
    if (ArrayBuffer.isView(o)) {
      if (o.slice) L.push([o, o.slice()])
      continue
    }
    if (o instanceof Map) {
      L.push([o, new Map(o)])
      for (const v of o.values()) next(v)
      continue
    }
    if (o instanceof Set) {
      L.push([o, new Set(o)])
      for (const v of o) next(v)
      continue
    }
    const list = Array.isArray(o),
      was = list ? o.slice() : { ...o }
    L.push([o, was])
    if (list) {
      if (typeof o[0] !== 'number' || o.some((v) => typeof v !== 'number')) for (const v of o) next(v)
    } else {
      for (const k in was) next(was[k])
      const p = Object.getPrototypeOf(o)
      if (p && p !== Object.prototype && !Object.hasOwn(p, 'constructor')) next(p)
    }
  }
  return () => {
    for (const [o, was] of L) {
      if (ArrayBuffer.isView(o)) o.set(was)
      else if (o instanceof Map) {
        o.clear()
        for (const [k, v] of was) o.set(k, v)
      } else if (o instanceof Set) {
        o.clear()
        for (const v of was) o.add(v)
      } else if (Array.isArray(o)) {
        o.length = was.length
        for (let i = 0; i < was.length; i++) if (o[i] !== was[i]) o[i] = was[i]
      } else {
        for (const k of Object.keys(o)) if (!(k in was)) delete o[k]
        for (const k in was) if (o[k] !== was[k]) o[k] = was[k]
      }
    }
  }
}
// The value of a uniform, and how it gets back into the same vector
const copy = (v) =>
  v === null || typeof v !== 'object' || v.isTexture
    ? v
    : Array.isArray(v)
      ? v.map(copy)
      : ArrayBuffer.isView(v)
        ? v.slice()
        : v.clone && v.copy
          ? v.clone()
          : v
const put = (v, was) => {
  if (v === was || v === null || typeof v !== 'object' || v.isTexture) return was
  if (Array.isArray(v)) {
    v.length = was.length
    for (let i = 0; i < was.length; i++) v[i] = put(v[i], was[i])
    return v
  }
  if (ArrayBuffer.isView(v)) {
    v.set(was)
    return v
  }
  return v.copy(was)
}
export function stand(scene, cars) {
  const guests = new Set(cars.flatMap((k) => [k.root, k.shade])),
    roots = scene.children.filter((o) => !guests.has(o)),
    objects = [],
    uniforms = new Map(),
    materials = new Map(),
    shapes = new Map(),
    own = new Set(),
    { pack, ...data } = scene.userData // pack: the karts of the last race, the first of a new one is the player's
  const value = (v) => {
    if (v?.isTexture) own.add(v)
  }
  for (const r of roots)
    r.traverse((o) => {
      objects.push([
        o,
        o.visible,
        o.renderOrder,
        o.layers.mask,
        o.count,
        o.position.clone(),
        o.quaternion.clone(),
        o.scale.clone(),
        o.matrix.clone(),
        o.material,
        o.geometry,
        o.children.slice(),
        { ...o.userData },
      ])
      const g = o.geometry
      if (g && !shapes.has(g)) {
        shapes.set(g, [g.drawRange.start, g.drawRange.count, g.instanceCount])
        own.add(g)
      }
      for (const m of [o.material].flat())
        if (m && !materials.has(m)) {
          materials.set(m, [m.color?.clone(), m.opacity, m.visible])
          own.add(m)
          for (const k in m) value(m[k])
          if (m.uniforms)
            for (const k in m.uniforms) {
              const u = m.uniforms[k]
              value(u.value)
              if (!uniforms.has(u)) uniforms.set(u, [u.value, copy(u.value)])
            }
        }
    })
  return {
    scene,
    own,
    back() {
      const gone = [],
        mine = new Set(roots)
      for (const o of scene.children.slice())
        if (!mine.has(o)) {
          scene.remove(o)
          gone.push(o)
        }
      for (const [
        o,
        visible,
        order,
        mask,
        count,
        p,
        q,
        s,
        m,
        material,
        geometry,
        children,
        user,
      ] of objects) {
        o.visible = visible
        o.renderOrder = order
        o.layers.mask = mask
        if (count !== undefined) o.count = count
        o.position.copy(p)
        o.quaternion.copy(q)
        o.scale.copy(s)
        o.matrix.copy(m)
        if (material) o.material = material
        if (geometry) o.geometry = geometry
        for (const k of o.children.slice())
          if (!children.includes(k) && !k.userData.piece) {
            o.remove(k)
            gone.push(k)
          } // piece: a run of tiles.js that was not needed before
        for (const k of children) if (k.parent !== o) o.add(k)
        for (const k in o.userData) if (!(k in user)) delete o.userData[k]
        Object.assign(o.userData, user)
      }
      for (const r of roots) if (r.parent !== scene) scene.add(r)
      for (const [g, [start, count, n]] of shapes) {
        g.setDrawRange(start, count)
        if (n !== undefined) g.instanceCount = n
      }
      for (const [m, [color, opacity, visible]] of materials) {
        if (color) m.color.copy(color)
        m.opacity = opacity
        m.visible = visible
      }
      for (const [u, [v, was]] of uniforms) u.value = v !== null && typeof v === 'object' ? put(v, was) : was
      for (const k in scene.userData) if (!(k in data)) delete scene.userData[k]
      Object.assign(scene.userData, data)
      if (scene.userData.strike) scene.userData.strike.now = null // Callisto, great.js: which side of the strike is on show. Asked for anew, or a Restart before the strike shows the crater
      return gone
    },
  }
}
const held = new WeakSet()
export function hold(gl, scene) {
  scene.traverse((o) => {
    for (const m of [o.material].flat())
      if (m) {
        const p = gl.properties.get(m).currentProgram
        if (p && !held.has(p)) {
          held.add(p)
          m.dispose = () => {}
        }
      }
  })
}
