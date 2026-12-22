// Painted sky drum and planetary disc. Camera translation never reaches this scene.
// Both maps are baked once. Stars have a very small luminance variation.
import * as T from 'three'
import { makeCanvas, TAU, clamp, lerp, random } from './mesh.js'
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

// Colors below are already display-referred. Keep the same palette values in
// the canvas, the vertex colors and the fragment shader.
const palettes = [
  // zenith, deep sky, middle sky, afterglow, horizon, dust, star tint
  [0x010209, 0x040612, 0x0c0d1a, 0x361b20, 0x973216, 0xc1cbff, 0xe2edff],
  [0x010209, 0x030612, 0x0c1423, 0x253652, 0x5475a5, 0xb2ccff, 0xe2edff],
  [0x010209, 0x020712, 0x051622, 0x0d3b48, 0x226d7a, 0xbad4ff, 0xe2edff],
  [0x03071c, 0x0c1a38, 0x174661, 0x9f5960, 0xf58f4c, 0xffdded, 0xd3edff],
]
function rgb(hex) {
  return [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
}
function smooth(t) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}

// Smooth lattice noise, shared by the sky and the planet.
function noiseTable() {
  const rand = random(1208)
  const data = Float32Array.from({ length: 65536 }, () => rand() - 0.5)
  function sample(i, j) {
    return data[((j & 255) << 8) + (i & 255)]
  }
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = smooth(x - i)
    return lerp(
      lerp(sample(i, j), sample(i + 1, j), a),
      lerp(sample(i, j + 1), sample(i + 1, j + 1), a),
      smooth(y - j)
    )
  }
}
function texture(ctx) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.wrapS = T.RepeatWrapping
  return map
}

// Store one channel per component. The galaxy is a low-frequency exposure
// built from dust, broken by extinction lanes, then overlaid with pinpoint
// stars of varying color temperature. No camera-size star geometry.
function paintStars(noise) {
  const w = 4096,
    h = 768
  const sky = makeCanvas(w, h),
    small = makeCanvas(w / 4, h / 4)
  const mist = small.createImageData(w / 4, h / 4)
  const rand = random(734)
  let offset = 0
  for (let j = 0; j < h / 4; j++) {
    const y = j / 18
    for (let i = 0; i < w / 4; i++) {
      const u = i / (w / 4),
        x = u * 16
      const plane = y - 5.65 + Math.sin(TAU * (u + 0.006)) * 5.3
      const curl = noise(x * 3, y) * 1.4 + noise(x * 6, 2 * y) * 0.63
      const grain = noise(x * 13, y * 6) * 0.4 + noise(x * 29, y * 13) * 0.31 + (rand() - 0.5) * 0.16
      const scatter = noise(x * 2, 2 * y) * 0.6 + noise(x * 6, y * 3) * 0.48 + grain
      const channel = plane + curl + grain * 0.49
      const core = clamp(1.09 - 0.36 * Math.abs(channel) + scatter * 0.5)
      const extinction = smooth((0.47 - Math.abs(channel + 0.23)) * 2.45)
      const cloud = (0.32 + 0.68 * core) * core * (1 - 0.76 * extinction)
      mist.data[offset++] = cloud * (91 + 63 * scatter) * smooth(Math.min(u, 1 - u) * 19)
      offset += 2
      mist.data[offset++] = 255
    }
  }
  small.putImageData(mist, 0, 0)
  sky.drawImage(small.canvas, 0, 0, w, h)
  const field = sky.getImageData(0, 0, w, h)
  const data = field.data
  for (let i = 0; i < 95000; i++) {
    const x = Math.floor(rand() * w),
      y = Math.floor(rand() * h)
    const center = (x + y * w) * 4
    if (i > 31000 && rand() * 128 > data[center]) continue
    const warm = rand() < 0.24,
      power = rand() ** 8
    const peak = 14 + 184 * power
    const r = power > 0.962 ? 4 : power > 0.55 ? 1 : 0
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const dist = dx * dx + dy * dy
        const k = 4 * (((x + dx) & (w - 1)) + (y + dy) * w)
        const flux = dist === 0 ? peak : r === 4 ? (peak * 0.47) / (dist * 1.24) : (peak * 0.106) / dist
        data[k + (warm ? 2 : 1)] += flux
      }
  }
  sky.putImageData(field, 0, 0)
  return texture(sky)
}

// A hand-picked strip from north to south. Each pair is a cloud belt's
// starting latitude and color. Warp it around a handful of smaller eddies
// and steer the bands either side of the Great Red Spot.
export const belts = [
  [-1, 0x766554],
  [-0.92, 0x8d7a61],
  [-0.86, 0xa99778],
  [-0.83, 0x887665],
  [-0.72, 0xab946e],
  [-0.7, 0xdbc79c],
  [-0.66, 0xbeab8a],
  [-0.58, 0x947454],
  [-0.53, 0x806454],
  [-0.51, 0xc29265],
  [-0.46, 0xe7d5ad],
  [-0.375, 0xf3e5c9],
  [-0.34, 0xe4c498],
  [-0.31, 0x995737],
  [-0.24, 0xa0603a],
  [-0.21, 0xd8925f],
  [-0.17, 0xe5c494],
  [-0.14, 0xffefcd],
  [-0.03, 0xe5c99d],
  [0.003, 0xf9e6bf],
  [0.066, 0xf2d6ac],
  [0.115, 0xd9ac79],
  [0.15, 0xbb7753],
  [0.17, 0x9a5739],
  [0.26, 0xb7734f],
  [0.29, 0xaa7050],
  [0.36, 0xdcb580],
  [0.385, 0xf8e2b9],
  [0.43, 0xf1e2c9],
  [0.46, 0xc2a279],
  [0.525, 0xe0cca8],
  [0.54, 0xb69970],
  [0.65, 0xab8663],
  [0.69, 0x907255],
  [0.76, 0xb69b7e],
  [0.81, 0x9a856f],
  [0.84, 0x776656],
  [0.95, 0x695a50],
  [1.1, 0x605449],
]
// The same disc for the orbital map: 640 px wide, radius 256
export const jupiterCanvas = () => paintJupiter(noiseTable()).image
function paintJupiter(noise, size) {
  return finish(jupiterRows(noise, size))
}
function finish(job) {
  let r
  do r = job.next()
  while (!r.done)
  return r.value
}
function* jupiterRows(noise, size = 640) {
  const ctx = makeCanvas(size, size),
    img = ctx.createImageData(size, size)
  // Precompute a smooth latitude gradient, then distort it in longitude.
  const strip = new Uint32Array(2048)
  for (let i = 0, k = 0; i < strip.length; i++) {
    const y = i / 1024 - 1
    while (y >= belts[k + 1][0]) k++
    const t = smooth((y - belts[k][0]) / (belts[k + 1][0] - belts[k][0]))
    for (const s of [16, 8, 0])
      strip[i] |= Math.round(lerp((belts[k][1] >> s) & 255, (belts[k + 1][1] >> s) & 255, t)) << s
  }
  let p = 0
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      if (!i && j % 4 === 3) yield
      const u = (i + 0.5 - size / 2) / (0.4 * size),
        v = (j + 0.5 - size / 2) / (0.4 * size)
      const d = Math.hypot(u, v)
      if (d >= 1) {
        const halo = clamp(1 - (d - 1) * 4)
        const sun = smooth(-u - 0.27 * v)
        img.data[p++] = 255
        img.data[p++] = 233
        img.data[p++] = 208
        img.data[p++] = sun * (halo ** 5 * 15 + halo ** 62 * 102)
        continue
      }
      // Tilt the rotational axis and project cloud bands onto the sphere.
      const x = 0.9563 * u - 0.2924 * v,
        y = 0.2924 * u + 0.9563 * v,
        z = Math.sqrt(1 - d * d)
      const lat = 0.9987 * y - 0.051 * z,
        lon = Math.atan2(x, z * 0.9987 + y * 0.051)
      const dx = (lon + 0.32) / 0.161,
        dy = (lat - 0.318) / 0.084
      const spot = Math.sqrt(dx * dx + dy * dy)
      const wave = noise(9 * lon, 17 * lat)
      const eddy = noise(19 * lon + wave * 1.4, 41 * lat + wave * 2.3)
      const swirl = spot + 0.075 * eddy + 0.032 * wave
      const line =
        lat +
        0.018 * wave +
        0.017 * eddy +
        0.007 * noise(53 * lon + eddy, lat * 126) -
        0.084 * dy * clamp((2.2 - spot) * 0.81) ** 2
      const c = strip[Math.floor(clamp(line * 0.5 + 0.5) * 2047)]
      const stroke =
        noise(lon * 11, line * 80) * 0.16 +
        noise(lon * 27, line * 176) * 0.091 +
        noise(lon * 65, line * 352) * 0.06
      const arc = swirl < 1.5 ? Math.atan2(dy, dx) + 16 * swirl : 0
      const curl = swirl + 0.091 * Math.sin(arc) + 0.04 * Math.cos(2 * arc)
      const storm =
        curl < 0.45
          ? 0xb8522a
          : curl < 0.69
            ? 0xc16134
            : curl < 0.88
              ? 0xb4552d
              : swirl < 0.95
                ? 0xdca36a
                : swirl < 1.14
                  ? 0xf9eccf
                  : 0xcaa483
      const blend = smooth((1.45 - swirl) * 3.35)
      // The sun is low on the left. A dim blue night side preserves a trace
      // of cloud structure without lighting up the shadow at the terminator.
      const light = -0.938 * u - 0.168 * v + 0.302 * z
      const day = smooth((light + 0.05) * 3.9)
      const radiance = 0.42 + 0.64 * Math.sqrt(Math.max(0, light))
      const limb = clamp(1 - z) ** 4 * smooth(light * 2)
      for (let k = 0; k < 3; k++) {
        const shift = 16 - k * 8
        const pigment = lerp((c >> shift) & 255, (storm >> shift) & 255, blend)
        const night = (k === 0 ? 2 : k === 1 ? 4 : 9) + pigment * 0.028
        const out = lerp(night, pigment * (radiance + stroke), day)
        img.data[p++] = lerp(out, k === 2 ? 197 : 233, limb * 0.65)
      }
      img.data[p++] = 255
    }
  ctx.putImageData(img, 0, 0)
  return texture(ctx)
}

function billboard(map) {
  map.colorSpace = T.SRGBColorSpace
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  )
  sprite.frustumCulled = false
  return sprite
}

const heights = [-0.97, -0.22, 0, 0.033, 0.093, 0.156, 0.31, 0.68, 1.4, 5, 200]
function makeDome() {
  const xyz = [],
    uv = [],
    ix = []
  const cuts = 128
  for (let i = 0; i <= cuts; i++) {
    const a = (i / cuts - 0.5) * TAU
    for (let j = 0; j < heights.length; j++) {
      const y = heights[j]
      xyz.push(Math.sin(a), y, -Math.cos(a))
      uv.push(i / cuts, 0.36 + (y * 4096) / (TAU * 768))
      if (i === cuts || j === heights.length - 1) continue
      const k = i * heights.length + j,
        l = k + heights.length
      ix.push(k, l, l + 1, k, l + 1, k + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(xyz.length), 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  const mat = new T.ShaderMaterial({
    uniforms: {
      dim: { value: 1 },
      eclipse: { value: 0 },
      tilt: { value: 0 },
      disc: { value: null },
      east: { value: new T.Vector3() },
      north: { value: new T.Vector3() },
      axis: { value: new T.Vector3() },
      radius: { value: 0 },
      dawn: { value: 0 },
      stars: { value: null },
      timer: { value: 0 },
      dust: { value: new T.Vector3() },
      tint: { value: new T.Vector3() },
    },
    depthWrite: false,
    depthTest: false,
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: `
      varying vec3 sight;
      varying vec2 vUv;
      varying vec3 vSky;
      varying float fade;
      void main(){
        sight=position;vUv=uv;
        vSky=color;
        fade=smoothstep(.01,.11,position.y)*(1.-smoothstep(.55,.74,position.y));
        vec4 screen=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=screen.xyww;
      }`,
    fragmentShader: `
      uniform sampler2D stars,disc;
      varying vec3 sight;
      uniform vec3 axis,east,north;
      uniform float radius,dim,eclipse,tilt;
      uniform vec3 dust,tint;
      uniform float timer,dawn;
      varying vec2 vUv;
      varying vec3 vSky;
      varying float fade;
      void main(){
        vec3 field=texture2D(stars,vUv).rgb;
        float pulse=.95+.05*sin(timer*1.4+dot(vUv,vec2(134.,21.)));
        vec3 light=field.r*dust*.42+(tint*field.g+vec3(1.,.86,.71)*field.b)*pulse;
        // Without air the stars burn down to the horizon and nothing glows above it.
        float thin=dim<.99?1.-smoothstep(.55,.74,normalize(sight).y):fade;
        vec3 sky=vSky*dim+thin*light;
        if(dawn>.5){
          vec2 d=(vUv-vec2(.452,.475))*vec2(5.333,1.);
          float r=length(d);
          sky+=fade*field.r*dust*.61+vec3(1.,.47,.18)*(.018/(.018+r*r*15.));
          sky+=vec3(1.,.82,.41)*(1.-smoothstep(.008,.010,r));
        }
        // The near Jovian disc spans up to 68 degrees. Sample it in
        // world directions so the limb stays in place at the edge of a turn.
        if(eclipse>.5){
          // The night side of Jupiter with the Sun behind it: the air at the limb bends a full ring of sunset around the disc.
          // The rings, seen edge on and lit from behind, run on where they leave the shadow.
          vec3 ray=normalize(sight);
          vec2 q=vec2(dot(ray,east),dot(ray,north))/radius;
          float r=length(q),side=.62+.38*dot(q/max(r,.001),vec2(cos(tilt+.35),sin(tilt+.35)));
          if(dot(ray,axis)>0.){
            float e=r-1.,line=dot(q,vec2(-sin(tilt),cos(tilt))),along=abs(dot(q,vec2(cos(tilt),sin(tilt))));
            sky*=smoothstep(-.004,.03,e)*.75+.25*step(0.,e);
            sky+=(vec3(1.7,1.30,.95)*exp(-abs(e)*330.)+vec3(.85,.30,.09)*exp(-abs(e-.003)*95.)+vec3(.30,.085,.022)*exp(-max(e,-e*3.)*12.))*side;
            float lit=smoothstep(1.,1.09,along)*exp(-(along-1.)*1.5);
            sky+=lit*(vec3(1.,.80,.56)*exp(-line*line*52000.)+vec3(.30,.19,.10)*exp(-line*line*1500.));
            // Lightning far down in the clouds: two or three storms, each a flicker every few seconds.
            if(e<0.&&timer>0.)for(int i=0;i<4;i++){
              float f=float(i),t=timer*.43+f*3.7,k=fract(sin(floor(t)*91.7+f*37.)*4375.5);
              vec2 at=vec2(cos(.55+f*.42+k*.3),sin(.55+f*.42+k*.3))*(.80+.13*fract(k*7.));
              float flash=step(.45,k)*exp(-fract(t)*9.)*(.6+.4*sin(fract(t)*70.));
              sky+=vec3(.45,.6,1.)*max(0.,flash)*exp(-dot(q-at,q-at)*(900.+1500.*k));
            }
          }
        }else if(radius>0.){
          vec3 ray=normalize(sight);
          if(dot(ray,axis)>0.){
            vec2 coord=vec2(dot(ray,east),dot(ray,north))/radius;
            if(dot(coord,coord)<1.52){
              vec4 planet=texture2D(disc,.5+.4*coord);
              sky=mix(sky,planet.rgb,planet.a*step(dot(coord,coord),1.4));
            }
          }
        }
        gl_FragColor=vec4(sky,1.);
      }`,
  })
  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  return mesh
}
export class Sky {
  constructor(renderer) {
    this.renderer = renderer
    this.scene = new T.Scene()
    this.dome = makeDome()
    const noise = (this.noise = noiseTable())
    this.dome.material.uniforms.stars.value = paintStars(noise)
    this.planet = billboard(paintJupiter(noise))
    this.planet.position.set(0.22, 0.153, -1)
    this.scene.add(this.dome, this.planet)
    this.setMoon(0)
  }
  // mood, for moons without air: {dim: how much of the painted glow stays, eclipse: 1 = Jupiter before the Sun, tilt: of its rings}
  setMoon(index, km, mood) {
    const palette = palettes[index]
    const shades = [4, 4, 4, 3, 2, 1, 0, 0, 0, 0, 0].map((i) => rgb(palette[i]))
    const colors = this.dome.geometry.attributes.color
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, ...shades[i % shades.length])
    colors.needsUpdate = true
    const u = this.dome.material.uniforms
    u.dawn.value = index === 3 && !km ? 1 : 0
    u.dim.value = mood?.dim ?? 1
    u.eclipse.value = mood?.eclipse ?? 0
    u.tilt.value = mood?.tilt ?? 0
    u.dust.value.fromArray(rgb(palette[5]))
    u.tint.value.fromArray(rgb(palette[6]))
    // The visible disc is 512 pixels across in its 640-pixel halo texture.
    const diameter = mood?.size
      ? (mood.size * TAU) / 360
      : km
        ? 2 * Math.asin(71492 / km)
        : ([19.5, 12.2, 7.65, 4.35][index] * TAU) / 360
    this.planet.visible = diameter < 0.55
    u.radius.value = 0
    if (!this.planet.visible) {
      if (!u.disc.value && !mood?.eclipse) {
        u.disc.value = finish((this.large ??= jupiterRows(this.noise, 1280)))
        this.large = null
      }
      const axis = u.axis.value.copy(this.planet.position).normalize()
      u.east.value.set(-axis.z, 0, axis.x).normalize()
      u.north.value.crossVectors(u.east.value, axis)
      u.radius.value = Math.sin(diameter * 0.5)
    }
    const distance = this.planet.position.length()
    this.planet.scale.setScalar((2 * distance * Math.tan(diameter / 2) * 640) / 512)
  }
  // The large Jupiter over the innermost moons, painted in idle moments of the menu. A moon that needs it earlier finishes it.
  warm(inMenu) {
    const u = this.dome.material.uniforms.disc
    if (u.value || this.queued || !globalThis.requestIdleCallback) return
    this.queued = true
    const batch = (deadline) => {
      if (u.value || !inMenu()) {
        this.queued = false
        return
      }
      this.large ??= jupiterRows(this.noise, 1280)
      const end = performance.now() + Math.min(4, deadline.timeRemaining())
      while (performance.now() < end) {
        const r = this.large.next()
        if (r.done) {
          u.value = r.value
          this.large = null
          break
        }
      }
      requestIdleCallback(batch)
    }
    requestIdleCallback(batch)
  }
  draw(camera, timeInSeconds) {
    this.dome.material.uniforms.timer.value = motion?.matches ? 0 : timeInSeconds
    this.scene.position.copy(camera.position)
    this.renderer.render(this.scene, camera)
  }
  dispose() {
    this.dome.material.uniforms.disc.value?.dispose()
    this.dome.material.uniforms.stars.value.dispose()
    this.dome.geometry.dispose()
    this.dome.material.dispose()
    this.planet.material.map.dispose()
    this.planet.material.dispose()
  }
}
