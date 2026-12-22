// The three looks of the picture, chosen in Settings and changed without a reload. Only the picture: shading and textures are the same in all of them.
//   sharp     as many lines as the screen and the graphics mode allow
//   console   480 lines, softly enlarged, 6 bits a colour with a fixed dither
//   tube      448 lines without antialiasing, 5 bits, colours run a little to the side, stronger colours, faint scan lines over everything
//   const looks=new Looks(view)   looks.set(name)   looks.next(dir)   looks.ratio(w,h,full) lines of the drawing buffer, or 0
//   looks.begin() before the frame is drawn, looks.end() when everything else is in the picture: the ending of the look goes over glow and bent air alike
// The canvas really has fewer lines, so everything that asks for its size stays right. Without antialiasing the scene goes into a target of the same size first.
// HUD and menus belong to the same picture: they get as soft as its lines are high, and the scan lines lie over both.
import * as T from 'three'
export const LOOKS = ['Sharp', 'Console', 'Tube TV']
const SPEC = [
  { lines: 0 },
  {
    lines: 480,
    smooth: true,
    soft: 0.42,
    glsl: 'float dz=mod(floor(gl_FragCoord.x)+2.*floor(gl_FragCoord.y),4.)/4.-.375;c=floor(c*63.+.5+dz)/63.;',
  },
  {
    lines: 448,
    smooth: false,
    soft: 0.55,
    glsl: `vec2 px1=vec2(1.2/float(textureSize(map,0).x),0.);vec3 l=texture2D(map,v-px1).rgb,r2=texture2D(map,v+px1).rgb;c=c*.6+l*.24+r2*.16;
          c+=(texture2D(near,v).rgb*.9+texture2D(wide,v).rgb*2.1)*.10*glow;c=(c-.5)*1.06+.52;float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,1.32);
          float dz=mod(floor(gl_FragCoord.x)+2.*floor(gl_FragCoord.y),4.)/4.-.375;c=floor(c*31.+.5+dz)/31.;`,
  },
]
const last = (set, glsl) =>
  new T.ShaderMaterial({
    uniforms: set,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:
      'varying vec2 v;uniform sampler2D map,near,wide;uniform float glow;void main(){vec3 c=texture2D(map,v).rgb;' +
      glsl +
      'gl_FragColor=vec4(c,1.);}',
  })
// ---- Points are as large on the screen as in Sharp, however few lines there are, and not brighter once they are smaller than one dot.
// point: lines now / lines in Sharp. Every material of a T.Points gets it, whoever makes it
const point = { value: 1 },
  TALL = ['high', 'uTall', 'tall'] // uniforms by which some shaders know the height of the canvas already: they are told Sharp's. The same word may be an ordinary variable elsewhere
function measure(m) {
  if (!m?.isShaderMaterial || m.uniforms.uPoint || !/gl_PointSize/.test(m.vertexShader)) return m
  m.uniforms.uPoint = point
  let own = m.vertexShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void dots()')
  const asked = (own.match(/uniform[^;]*;/g) ?? []).join(' ')
  for (const n of TALL)
    if (RegExp(`\\b${n}\\b`).test(asked))
      own = own
        .split(/(uniform[^;]*;)/)
        .map((s, i) => (i % 2 ? s : s.replace(RegExp(`\\b${n}\\b`, 'g'), `(${n}/uPoint)`)))
        .join('')
  m.vertexShader =
    'uniform float uPoint;varying float vThin;\n' +
    own +
    '\nvoid main(){dots();float g=gl_PointSize,s=max(g*uPoint,1.),was=max(g,1.);vThin=uPoint<1.?was*was*uPoint*uPoint/(s*s):1.;gl_PointSize=uPoint<1.?s:g;}'
  // Added light fades by its strength. Colours that already carry their cover fade as a whole
  const whole = m.premultipliedAlpha || (m.blending === T.CustomBlending && m.blendSrc === T.OneFactor)
  m.fragmentShader =
    'varying float vThin;\n' +
    m.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void dots()') +
    '\nvoid main(){dots();gl_FragColor' +
    (whole ? '' : '.a') +
    '*=vThin;}'
  return m
}
Object.defineProperty(T.Points.prototype, 'material', {
  configurable: true,
  get() {
    return this.dots
  },
  set(m) {
    this.dots = measure(m)
  },
})

export class Looks {
  constructor(view) {
    this.view = view
    this.gl = view.gl
    this.at = 0
    this.flat = this.copy = null
    this.uniforms = { map: { value: null }, near: { value: null }, wide: { value: null }, glow: { value: 0 } }
    this.ends = SPEC.map((s) => (s.glsl ? last(this.uniforms, s.glsl) : null))
    this.scene = new T.Scene()
    this.cam = new T.Camera()
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2))
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }
  get name() {
    return LOOKS[this.at]
  }
  // Portrait phones: the lines run along the short side, or the picture would be a stamp
  ratio(w, h, full) {
    const { lines } = SPEC[this.at],
      r = lines ? Math.min(full, lines / Math.min(w, h)) : full
    point.value = this.view.post.fine = r / full
    this.soft()
    return lines ? r : 0
  }
  set(name) {
    const i = Math.max(0, LOOKS.indexOf(name))
    if (i === this.at) return
    this.at = i
    this.drop()
    this.view.resize()
  }
  next(dir = 1) {
    this.set(LOOKS[(this.at + dir + LOOKS.length) % LOOKS.length])
    return this.name
  }
  // What lies over the picture, in style.css: how soft it is, and the scan lines. A pair of lines is a whole number of dots of the real screen high:
  // drawn at 448 lines sharp they would beat with those dots and form bands. peak: the middle of the dot that is darkest, dark: how dark it is at the top of a pair
  soft() {
    const { lines, soft } = SPEC[this.at],
      r = document.documentElement,
      put = (k, v) => r.style.setProperty(k, v)
    r.dataset.look = ['sharp', 'console', 'tube'][this.at]
    if (!lines) return
    const one = Math.min(innerWidth, innerHeight) / lines,
      dpr = devicePixelRatio || 1,
      n = Math.max(2, Math.round(2 * one * dpr)),
      peak = (Math.floor(n / 2) + 0.5) / n,
      alpha = 0.16
    put('--soft', (soft * one).toFixed(3) + 'px')
    put('--pair', n / dpr + 'px')
    put('--zero', ((peak - 0.5) * n) / dpr + 'px')
    put('--peak', (peak * n) / dpr + 'px')
    put('--dark', `rgb(0 0 0/${alpha})`)
    put('--edge', `rgb(0 0 0/${(alpha * (2 * peak - 1)).toFixed(4)})`)
  }
  // ---- no antialiasing: the canvas always has it, so the scene is drawn into a target of the same size without
  begin() {
    if (SPEC[this.at].smooth !== false) return
    const { width: w, height: h } = this.gl.domElement
    if (this.flat?.width !== w || this.flat.height !== h) {
      this.drop()
      this.flat = new T.WebGLRenderTarget(w, h, {
        generateMipmaps: false,
        colorSpace: T.SRGBColorSpace,
        internalFormat: 'RGBA8',
      })
      this.flat.isXRRenderTarget = true
    } // three's way to say: treat it like the canvas. Same programs, same colours; RGBA8, so that nothing is encoded twice and light adds up as it does there
    this.gl.setRenderTarget(this.flat)
  }
  // ---- the ending. Without antialiasing everything is in our own target by now. Otherwise it is on the canvas and has to be copied once more: a small picture, so it costs little
  end() {
    const pass = this.ends[this.at]
    if (!pass) return
    const {
        gl,
        uniforms: u,
        view: { post },
      } = this,
      { width: w, height: h } = gl.domElement,
      m = post.mix.uniforms
    if (this.flat) u.map.value = this.flat.texture
    else {
      if (this.copy?.image.width !== w || this.copy.image.height !== h) {
        this.copy?.dispose()
        this.copy = new T.FramebufferTexture(w, h)
        this.copy.minFilter = this.copy.magFilter = T.LinearFilter
      }
      gl.copyFramebufferToTexture(this.copy)
      u.map.value = this.copy
    }
    u.near.value = m.near.value
    u.wide.value = m.wide.value
    u.glow.value = post.on ? m.glow.value : 0
    this.quad.material = pass
    gl.setRenderTarget(null)
    gl.render(this.scene, this.cam)
  }
  drop() {
    this.flat?.dispose()
    this.copy?.dispose()
    this.flat = this.copy = null
  }
}
