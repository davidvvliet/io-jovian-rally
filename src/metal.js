// Chrome type and slabs: letters as solid bodies, cut from the game's own font, with a chamfer, side walls and a painted sky to mirror. One draw call.
//   const m=new Metal(gl)                      gl: a WebGL2 context. m.cut(ms) a few letters at a time until it returns true, then m.ready
//   m.begin(w,h,rem,sky) … m.end()             size in pixels, pixels per rem, colours to mirror {top,high,horizon,low,floor}
//   m.text('FINAL LAP',{x,y,z,size,...})       size = height of the capitals in rem, origin in the middle of the picture, y up. Returns its width
//   m.slab({x,y,w,h,...})  a plate             m.lamp({x,y,w,h,lit})  a lit cell. from, over, red 0..1, flow: from there on to the right it turns red within so many rem, and runs to the left             m.flash({x,y,w,h,bar})  light
//   m.push({x,y,z,rx,ry,rz,s,alpha}) … m.pop() everything between hangs on one plate
// Common options: rx ry rz (radians), sx sy (stretch), slant, tint [r,g,b], ink (width of the dark edge), depth, bevel, glint -1..2, alpha, heat 0..1, anchor 0..1.
// letter(i,n,l) fills l.x y z rx ry rz s alpha for letter i of n
// Signs that no font has, drawn in a square of 1: radiation, turn round to the left and to the right, the road goes right
const SIGNS = {
  '\u2622': (x) => {
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 3 + Math.PI
      x.beginPath()
      x.arc(0.5, 0.5, 0.5, a - Math.PI / 6, a + Math.PI / 6)
      x.arc(0.5, 0.5, 0.17, a + Math.PI / 6, a - Math.PI / 6, true)
      x.fill()
    }
    x.beginPath()
    x.arc(0.5, 0.5, 0.105, 0, 7)
    x.fill()
  },
  '\u21b6': (x) => {
    x.translate(1, 0)
    x.scale(-1, 1)
    SIGNS['\u21b7'](x)
  },
  '\u21b7': (x) => {
    x.lineWidth = 0.19
    x.strokeStyle = '#fff'
    x.beginPath()
    x.moveTo(0.18, 0.99)
    x.lineTo(0.18, 0.4)
    x.arc(0.45, 0.4, 0.27, Math.PI, 0)
    x.lineTo(0.72, 0.62)
    x.stroke()
    x.beginPath()
    x.moveTo(0.4, 0.56)
    x.lineTo(1.04, 0.56)
    x.lineTo(0.72, 0.99)
    x.fill()
  },
  '\u21b1': (x) => {
    x.lineWidth = 0.19
    x.strokeStyle = '#fff'
    x.beginPath()
    x.moveTo(0.16, 0.99)
    x.lineTo(0.16, 0.56)
    x.arcTo(0.16, 0.36, 0.36, 0.36, 0.2)
    x.lineTo(0.62, 0.36)
    x.stroke()
    x.beginPath()
    x.moveTo(0.56, 0.04)
    x.lineTo(0.99, 0.36)
    x.lineTo(0.56, 0.68)
    x.fill()
  },
}
const F = 128,
  PAD = 26,
  CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:;'+-−×/%!?&•·#()" + Object.keys(SIGNS).join(''),
  SPAN = PAD
const VERT = `#version 300 es
in vec2 q;in vec4 box,uv,m0,m1,m2,eye,tint,look,more;uniform vec2 frame;uniform float dist;
out vec2 l,t;out vec3 e;flat out vec4 vb,vu,vt,vl,vm;flat out mat3 R;
void main(){vec2 p=box.xy+q*box.zw;l=p;t=uv.xy+q*uv.zw;e=eye.xyz;vb=box;vu=uv;vt=tint;vl=look;vm=more;
 vec3 w=vec3(dot(m0,vec4(p,0.,1.)),dot(m1,vec4(p,0.,1.)),dot(m2,vec4(p,0.,1.)));
 R=transpose(mat3(m0.xyz,m1.xyz,m2.xyz));
 float d=dist-w.z;gl_Position=vec4(w.xy/frame*dist,0.,d);}`
// look: kind (0 letter, 1 slab, 2 light), size of a letter or height of a slab, depth, bevel. more: ink, glint, alpha, heat
const FRAG = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 l,t;in vec3 e;flat in vec4 vb,vu,vt,vl,vm;flat in mat3 R;uniform sampler2D atlas;uniform vec3 top,high,edge,low,floor_;uniform float line;out vec4 o;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float S(vec2 p){                                   // distance to the outline in rem, inside positive
  if(vl.x<.5){vec2 k=(p-vb.xy)/vb.zw,q=clamp(k,.004,.996);float o=length((k-q)*vb.zw);return texture(atlas,vu.xy+q*vu.zw).r*vl.y-o;}
  vec2 h=vb.zw*.5-vl.w-.25,c=abs(p-(vb.xy+vb.zw*.5))-h;float r=.18;vec2 k=c+r;return -(length(max(k,0.))+min(max(k.x,k.y),0.)-r)+0.;}
vec3 sky(vec3 r,float soft){
  float y=r.y;vec3 c=mix(high,top,smoothstep(.02,.85,y));c=mix(c,edge,exp(-pow(max(y,0.)/(.10+soft),1.5)));
  vec3 g=mix(low,floor_,smoothstep(-.02,-.75,y));c=mix(g,c,smoothstep(-.012-soft*.5,.012+soft*.5,y));
  c+=vec3(1.5)*smoothstep(.10,.03,abs(r.x*.8+r.y*.6-.62))*step(0.,y);return c;}
void main(){
  if(vl.x>1.5&&vl.x<3.5){vec2 c=(l-(vb.xy+vb.zw*.5))/(vb.zw*.5);float a=vl.x<2.5?exp(-dot(c,c)*3.2)*(1.-smoothstep(.8,1.,length(c))):pow(max(0.,1.-abs(c.y)),2.5)*(1.-smoothstep(.55,1.,abs(c.x)));o=vec4(vt.rgb*a*vm.z,0.);return;}
  float b=vl.w,D=vl.z,px=length(fwidth(l))*.75;vec2 v=(l-e.xy)/e.z;
  float best=-9.,hit=-1.;vec2 at=l;float s=S(l);best=s;
  // How far the back is shifted against the front in this place, in points: nothing of the body can reach further, and it takes no more steps than that
  float way=length(v)*D;if(s<-(way+vm.x+px*2.))discard;
  int N=int(clamp(ceil(way/px*.8),3.,24.));float zp=0.;
  for(int i=0;i<=N;i++){float z=D*float(i)/float(N);vec2 p=l+v*z;float d=S(p);best=max(best,d);if(d>0.&&z>=max(0.,b-d)){hit=z;at=p;
      float a=zp,c=z;for(int k=0;k<4;k++){float m=(a+c)*.5;vec2 q=l+v*m;float n=S(q);if(n>0.&&m>=max(0.,b-n)){c=m;at=q;hit=m;}else a=m;}break;}zp=z;}
  if(hit>0.)best=max(best,max(S(l+v*D),S(l+v*mix(hit,D,.5))));                  // how deep the ray goes in, not how deep the first sample happened to be: else the walls get scales
  float body=clamp(best/px+.5,0.,1.),rim=clamp((best+vm.x)/px+.5,0.,1.);
  if(rim<=0.)discard;
  vec3 ink=vec3(.012,.018,.04),c=ink;
  if(hit>=0.){
    float d=S(at),h=max(px*1.2,vl.x<.5?vl.y*.026:.03);vec2 g=vec2(S(at+vec2(h,0.))-S(at-vec2(h,0.)),S(at+vec2(0.,h))-S(at-vec2(0.,h)));g=length(g)>1e-5?normalize(g):vec2(0.);
    float flat_=smoothstep(b*.98,b*1.06,d),wall=hit>b*1.02&&d<b?1.:0.;
    float tall=vl.x<.5?vl.y:vb.w*.5;vec2 mid=vl.x<.5?vec2(vb.x+vb.z*.5,vl.y*.5):vb.xy+vb.zw*.5;
    float v01=(at.y-mid.y)/tall;                                                   // -.5 .. .5
    vec3 n;if(vl.x<.5)n=mix(vec3(-g*.92,.75),vec3(.10*v01,v01*1.15+.06,1.),flat_);else n=mix(vec3(-g,.8),vec3(.02*(at.x-mid.x)/vb.z,.10+v01*.12,1.),flat_);
    if(wall>.5)n=vec3(-g,.05);
    n=normalize(R*normalize(n));vec3 r=reflect(vec3((l+vec2(0.))*0.004,-1.),n);
    float rough=vl.x<.5?.02:.22;vec3 m=sky(r,rough);
    if(vl.x<.5){c=m*mix(vt.rgb,vec3(1.),.18*smoothstep(1.,1.8,dot(m,vec3(.33))));c+=vt.rgb*.05;vec3 two=vt.rgb*mix(mix(.50,.80,clamp((v01+.5)*2.,0.,1.)),mix(1.02,1.38,clamp(v01*2.,0.,1.)),smoothstep(-.05,.05,v01))*mix(1.-.42*g.y,1.,flat_);c=mix(two*(wall>.5?.35:1.),c,vt.a);c*=1.-.62*wall*(hit/D);}
    else if(vl.x>3.5){float g_=vm.w,mid_=exp(-pow(v01*2.4,2.));vec3 hue=vt.rgb;
      if(vu.z>0.){float n=noise(vec2(at.x*.42+vu.w,at.y*1.3))*.65+noise(vec2(at.x*1.1+vu.w*2.1,at.y*2.6+7.))*.35,k=smoothstep(.05,.8,(at.x-vu.x)/vu.y+.45*(n-.5))*vu.z;hue=mix(hue,vec3(1.5,.05,.004),k)*(1.+vu.z*(1.3*n-.55));}
      c=mix(vec3(.015,.02,.035)+m*.10,hue*(.45+1.1*mid_)*g_+m*hue*.12,g_);if(flat_<.5)c=mix(m*.22,hue*.8,g_*.7);if(wall>.5)c*=.4;}
    else{float br=noise(vec2(at.x*.35,at.y*26.))*.5+noise(vec2(at.x*.9,at.y*70.))*.5;c=mix(vt.rgb,m*vt.rgb*1.3+m*.03,.45)*(.80+.34*br);c*=mix(1.,.70+.30*step(.5,fract(gl_FragCoord.y/line)),flat_);
      c*=mix(1.,.72+.5*(v01+.5),flat_);c=mix(m*vec3(.85,.9,1.),c,flat_);if(wall>.5)c=m*.22;}
    float sweep=exp(-pow((at.x-mid.x)/max(vl.x<.5?vl.y*.7:vb.z*.09,.01)-(vm.y-.5)*(vl.x<.5?5.:11.)+v01*1.1,2.)*5.);c+=sweep*vec3(1.1,1.12,1.2)*(vl.x<.5?.9:.28);
    if(vl.x<3.5)c=mix(c,c*.4+vec3(2.2,.75,.18),vm.w*(1.-.4*flat_));
  }
  c=c/(1.+c*.18);c=pow(max(c,0.),vec3(1./1.9));c=mix(ink,c,body);
  float a=rim*vm.z*(vl.x<.5?1.:vt.a);o=vec4(c*a,a);}`
// Distance to the outline for every pixel of a drawn letter (Felzenszwalb and Huttenlocher), the soft edge of the font taken into account
const INF = 1e20
function edt1(f, d, v, z, n) {
  v[0] = 0
  z[0] = -INF
  z[1] = INF
  for (let q = 1, k = 0, s = 0; q < n; q++) {
    do {
      const r = v[k]
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2
    } while (s <= z[k] && --k > -1)
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = INF
  }
  for (let q = 0, k = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    const r = v[k]
    d[q] = f[r] + (q - r) * (q - r)
  }
}
function edt(g, w, h) {
  const n = Math.max(w, h),
    f = new Float64Array(n),
    d = new Float64Array(n),
    v = new Int32Array(n),
    z = new Float64Array(n + 1)
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x]
    edt1(f, d, v, z, h)
    for (let y = 0; y < h; y++) g[y * w + x] = d[y]
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x]
    edt1(f, d, v, z, w)
    for (let x = 0; x < w; x++) g[y * w + x] = d[x]
  }
}
const NUM = 36,
  MAX = 420,
  { sin, cos } = Math,
  WHITE = [1, 1, 1],
  PLATE = [0.05, 0.065, 0.1]
// Room to reckon in, made once: a frame of this must not leave rubbish behind
const mat = () => new Float64Array(9),
  A = mat(),
  B = mat(),
  C = mat(),
  D = mat(),
  at = new Float64Array(3),
  box = new Float64Array(4),
  uv = new Float64Array(4)
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const own = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, alpha: 1, px: 0, py: 0 }
const turn = (o, rx, ry, rz, k) => {
  const a = cos(rx),
    b = sin(rx),
    c = cos(ry),
    s = sin(ry),
    e = cos(rz),
    f = sin(rz)
  o[0] = c * e * k
  o[1] = -c * f * k
  o[2] = s * k
  o[3] = (b * s * e + a * f) * k
  o[4] = (a * e - b * s * f) * k
  o[5] = -b * c * k
  o[6] = (b * f - a * s * e) * k
  o[7] = (a * s * f + b * e) * k
  o[8] = a * c * k
  return o
}
const mul = (o, p, q) => {
  for (let i = 0; i < 9; i += 3)
    for (let j = 0; j < 3; j++) o[i + j] = p[i] * q[j] + p[i + 1] * q[3 + j] + p[i + 2] * q[6 + j]
  return o
}
export class Metal {
  constructor(gl, font = 'Rally') {
    this.gl = gl
    this.font = font
    const sh = (k, s) => {
      const x = gl.createShader(k)
      gl.shaderSource(x, s)
      gl.compileShader(x)
      return x
    }
    const p = (this.p = gl.createProgram())
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(p)
    this.ready = false
    this.n = 0
    this.plates = []
    this.deep = 0
    this.dist = 110
    // Where each letter lies on the sheet
    const c = (this.canvas = document.createElement('canvas')),
      x = c.getContext('2d', { willReadFrequently: true }),
      W = 2048
    x.font = F + 'px ' + font
    const cap = (this.cap = x.measureText('H').actualBoundingBoxAscent)
    const g = (this.g = { ' ': { adv: F * 0.3 } }),
      H = Math.ceil(cap * 1.32 + PAD * 2)
    let u = 0,
      v = 0
    for (const k of CHARS) {
      const wide = SIGNS[k] ? cap * 1.12 : x.measureText(k).width,
        w = Math.ceil(wide + PAD * 2)
      if (u + w > W) {
        u = 0
        v += H
      }
      g[k] = { u, v, w, h: H, adv: wide }
      u += w
    }
    this.W = W
    this.H = v + H
    this.todo = [...CHARS]
  }
  start() {
    const gl = this.gl,
      p = this.p
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    this.at = {}
    for (const n of ['atlas', 'frame', 'dist', 'line', 'top', 'high', 'edge', 'low', 'floor_'])
      this.at[n] = gl.getUniformLocation(p, n)
    const t = (this.tex = gl.createTexture())
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, this.W, this.H)
    for (const [k, z] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, z)
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    let a = gl.getAttribLocation(p, 'q')
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    this.data = new Float32Array(NUM * MAX)
    this.buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf)
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW)
    ;['box', 'uv', 'm0', 'm1', 'm2', 'eye', 'tint', 'look', 'more'].forEach((n, i) => {
      a = gl.getAttribLocation(p, n)
      if (a < 0) return
      gl.enableVertexAttribArray(a)
      gl.vertexAttribPointer(a, 4, gl.FLOAT, false, NUM * 4, i * 16)
      gl.vertexAttribDivisor(a, 1)
    })
    gl.bindVertexArray(null)
  }
  // The letters of the font as distances, a few at a time: ms is how long it may take now. True when all are there
  cut(ms = 4) {
    if (this.ready) return true
    if (!this.tex) this.start()
    const gl = this.gl,
      t = performance.now(),
      cap = this.cap,
      c = this.canvas,
      x = c.getContext('2d')
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    while (this.todo.length) {
      const k = this.todo.shift(),
        q = this.g[k],
        n = q.w * q.h,
        o = new Float64Array(n),
        i = new Float64Array(n),
        r = new Float32Array(n)
      c.width = q.w
      c.height = q.h
      x.font = F + 'px ' + this.font
      x.fillStyle = '#fff'
      if (SIGNS[k]) {
        x.translate(PAD + cap * 0.06, PAD + cap * 0.06)
        x.scale(cap, cap)
        SIGNS[k](x)
      } else x.fillText(k, PAD, PAD + cap * 1.06)
      const d = x.getImageData(0, 0, q.w, q.h).data
      for (let j = 0; j < n; j++) {
        const a = d[j * 4 + 3] / 255
        o[j] = a >= 1 ? 0 : a <= 0 ? INF : Math.max(0, 0.5 - a) ** 2
        i[j] = a >= 1 ? INF : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2
      }
      edt(o, q.w, q.h)
      edt(i, q.w, q.h)
      for (let j = 0; j < n; j++) r[j] = (Math.sqrt(i[j]) - Math.sqrt(o[j])) / cap
      gl.texSubImage2D(gl.TEXTURE_2D, 0, q.u, q.v, q.w, q.h, gl.RED, gl.FLOAT, r)
      if (performance.now() - t > ms) break
    }
    if (!this.todo.length) this.canvas = null
    return (this.ready = !this.todo.length)
  }
  begin(w, h, rem, sky, dpr = 1) {
    this.dpr = dpr
    this.n = this.deep = 0
    this.w = w
    this.h = h
    this.rem = rem
    this.sky = sky
  }
  push({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, alpha = 1 }) {
    const g = (this.plates[this.deep] ??= { m: mat(), x: 0, y: 0, z: 0, alpha: 1 }),
      up = this.deep ? this.plates[this.deep - 1] : null
    turn(up ? A : g.m, rx, ry, rz, s)
    if (up) {
      const m = up.m
      mul(g.m, m, A)
      g.x = m[0] * x + m[1] * y + m[2] * z + up.x
      g.y = m[3] * x + m[4] * y + m[5] * z + up.y
      g.z = m[6] * x + m[7] * y + m[8] * z + up.z
      g.alpha = up.alpha * alpha
    } else {
      g.x = x
      g.y = y
      g.z = z
      g.alpha = alpha
    }
    this.deep++
  }
  pop() {
    this.deep--
  }
  // One body: its box and its place on the sheet are in box and uv. l: what this letter does on its own
  put(o, kind, size, depth, bevel, ink, fill, l, slant = o.slant ?? 0, heat = o.heat || 0) {
    const alpha = (o.alpha ?? 1) * (l ? l.alpha : 1) * (this.deep ? this.plates[this.deep - 1].alpha : 1)
    if (this.n >= MAX || alpha <= 0.004) return
    const d = this.data,
      k = this.n++ * NUM,
      sx = o.sx ?? 1,
      sy = o.sy ?? 1,
      tint = o.tint ?? (kind === 1 ? PLATE : WHITE)
    turn(A, o.rx || 0, o.ry || 0, o.rz || 0, 1)
    B[0] = sx
    B[1] = slant * sy
    B[2] = 0
    B[3] = 0
    B[4] = sy
    B[5] = 0
    B[6] = 0
    B[7] = 0
    B[8] = 1
    let Q = mul(C, A, B)
    at[0] = o.x || 0
    at[1] = o.y || 0
    at[2] = o.z || 0
    if (l) {
      // turned about its own middle
      turn(A, l.rx, l.ry, l.rz, l.s)
      const a = l.px + l.x - A[0] * l.px - A[1] * l.py,
        b = l.py + l.y - A[3] * l.px - A[4] * l.py,
        c = l.z - A[6] * l.px - A[7] * l.py
      for (let i = 0; i < 3; i++) at[i] += C[i * 3] * a + C[i * 3 + 1] * b + C[i * 3 + 2] * c
      Q = mul(D, C, A)
    }
    if (this.deep) {
      const g = this.plates[this.deep - 1],
        m = g.m,
        a = at[0],
        b = at[1],
        c = at[2]
      at[0] = m[0] * a + m[1] * b + m[2] * c + g.x
      at[1] = m[3] * a + m[4] * b + m[5] * c + g.y
      at[2] = m[6] * a + m[7] * b + m[8] * c + g.z
      Q = mul(B, m, Q)
    }
    // Small letters are there to be read: below some 44 points high two calm tones instead of a reflection full of edges, all of the chrome from 70 up
    if (fill === undefined) {
      const x = clamp01(
        ((((Math.hypot(Q[1], Q[4], Q[7]) * size * this.rem) / this.dpr) * this.dist) / (this.dist - at[2]) -
          44) /
          26
      )
      fill = 0.05 + 0.95 * x * x * (3 - 2 * x)
    }
    // The eye, seen from the letter
    const a = Q[0],
      b = Q[1],
      c = Q[2],
      e = Q[3],
      f = Q[4],
      g = Q[5],
      h = Q[6],
      i = Q[7],
      j = Q[8],
      u = f * j - g * i,
      v = e * j - g * h,
      w = e * i - f * h,
      det = a * u - b * v + c * w || 1e-9,
      ex = -at[0],
      ey = -at[1],
      ez = this.dist - at[2]
    d[k] = box[0]
    d[k + 1] = box[1]
    d[k + 2] = box[2]
    d[k + 3] = box[3]
    d[k + 4] = uv[0]
    d[k + 5] = uv[1]
    d[k + 6] = uv[2]
    d[k + 7] = uv[3]
    d[k + 8] = a
    d[k + 9] = b
    d[k + 10] = c
    d[k + 11] = at[0]
    d[k + 12] = e
    d[k + 13] = f
    d[k + 14] = g
    d[k + 15] = at[1]
    d[k + 16] = h
    d[k + 17] = i
    d[k + 18] = j
    d[k + 19] = at[2]
    d[k + 20] = (u * ex + (c * i - b * j) * ey + (b * g - c * f) * ez) / det
    d[k + 21] = (-v * ex + (a * j - c * h) * ey + (c * e - a * g) * ez) / det
    d[k + 22] = (w * ex + (b * h - a * i) * ey + (a * f - b * e) * ez) / det
    d[k + 23] = 0
    d[k + 24] = tint[0]
    d[k + 25] = tint[1]
    d[k + 26] = tint[2]
    d[k + 27] = fill
    d[k + 28] = kind
    d[k + 29] = size
    d[k + 30] = depth
    d[k + 31] = bevel
    d[k + 32] = ink
    d[k + 33] = o.glint ?? -1
    d[k + 34] = alpha
    d[k + 35] = heat
  }
  width(t, size, track = 0) {
    let w = 0
    for (let i = 0; i < t.length; i++) w += ((this.g[t[i]]?.adv ?? 0) / this.cap) * size + track
    return w - track
  }
  text(t, o) {
    const size = o.size ?? 4,
      s = size / this.cap,
      track = o.track || 0,
      n = t.length,
      wide = this.width(t, size, track),
      cap = this.cap
    const fill = o.fill,
      depth = o.depth ?? size * 0.2,
      bevel = o.bevel ?? size * 0.085,
      ink = o.ink ?? size * 0.05
    let x = -wide * (o.anchor ?? 0.5)
    for (let i = 0; i < n; i++) {
      const q = this.g[t[i]]
      if (!q) continue
      const w = q.adv * s
      if (q.w) {
        let l = null
        if (o.letter) {
          l = own
          l.x = l.y = l.z = l.rx = l.ry = l.rz = 0
          l.s = l.alpha = 1
          l.px = x + w / 2
          l.py = size / 2
          o.letter(i, n, l)
        }
        box[0] = x - PAD * s
        box[1] = -(q.h - PAD - cap * 1.06) * s
        box[2] = q.w * s
        box[3] = q.h * s
        uv[0] = q.u / this.W
        uv[1] = (q.v + q.h) / this.H
        uv[2] = q.w / this.W
        uv[3] = -q.h / this.H
        this.put(o, 0, size, depth, bevel, ink, fill, l)
      }
      x += w + track
    }
    return wide
  }
  slab(o) {
    const { w, h } = o,
      b = o.bevel ?? 0.16,
      m = b + 0.25
    box[0] = -w * (o.anchor ?? 0.5) - m
    box[1] = -h / 2 - m
    box[2] = w + 2 * m
    box[3] = h + 2 * m
    uv.fill(0)
    this.put(o, 1, h, o.depth ?? 0.7, b, o.ink ?? 0.12, o.fill ?? 0.96, null, o.slant ?? 0.2)
  }
  lamp(o) {
    const { w, h } = o,
      b = 0.12,
      m = b + 0.25
    box[0] = -w / 2 - m
    box[1] = -h / 2 - m
    box[2] = w + 2 * m
    box[3] = h + 2 * m
    uv.fill(0)
    if (o.red > 0) {
      uv[0] = o.from - o.x
      uv[1] = o.over
      uv[2] = o.red
      uv[3] = o.flow
    }
    this.put(o, 4, h, 0.3, b, 0.12, 1, null, o.slant ?? 0.2, o.lit ?? 1)
  }
  flash(o) {
    const { w, h } = o
    box[0] = -w / 2
    box[1] = -h / 2
    box[2] = w
    box[3] = h
    uv.fill(0)
    this.put(o, o.bar ? 3 : 2, 1, 0, 0, 0, 1, null)
  }
  end() {
    const gl = this.gl,
      s = this.sky,
      u = this.at
    if (!this.n) return
    gl.useProgram(this.p)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * NUM)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.uniform1i(u.atlas, 0)
    gl.uniform2f(u.frame, this.w / this.rem / 2, this.h / this.rem / 2)
    gl.uniform1f(u.dist, this.dist)
    gl.uniform1f(u.line, Math.max(2, Math.round(this.rem * 0.3)))
    gl.uniform3fv(u.top, s.top)
    gl.uniform3fv(u.high, s.high)
    gl.uniform3fv(u.edge, s.horizon)
    gl.uniform3fv(u.low, s.low)
    gl.uniform3fv(u.floor_, s.floor)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n)
    gl.bindVertexArray(null)
  }
}
