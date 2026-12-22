// Juniper Heights from outside: a cylinder of three land strips and three long windows, a great round window at one end,
// the hub with its docks at the other, a ring of farm pods, and three mirrors hinged at the hub end. Unit is the radius; the axis is z,
// the round window faces -z. What shows through the glass is worked out per pixel: the ray goes on to the far side of the valley.
//   const s=buildStation(scene,sun,jove)   s.root   s.update(t)   s.set({night:0..1,open:0..1})
import * as T from 'three'
import { lerp, random, PI, TAU } from './mesh.js'
// Same measures as juniper.js: floor radius 180 m, z from -230 to 230, land strips 76.4 degrees wide with the first one straight down,
// round window of radius 128 with 12 spokes, hillside closed at z 345
export const LONG = 460 / 180,
  EYE = 128 / 180,
  LAND = (76.4 * PI) / 180
const { sin, cos } = Math,
  H = LONG / 2,
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const HULL = 0,
  GLASS = 1,
  STEEL = 2,
  MIRROR = 3,
  LAMP = 4,
  PORT = 5
class Kit {
  constructor() {
    this.p = []
    this.n = []
    this.c = []
    this.k = []
  }
  put(g, c, kind, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    if (g.index) g = g.toNonIndexed()
    const m = new T.Matrix4().compose(
        V(...p),
        new T.Quaternion().setFromEuler(new T.Euler(...r, 'ZYX')),
        V(...s)
      ),
      nm = new T.Matrix3().getNormalMatrix(m),
      v = V(),
      k = new T.Color(c),
      { position: P, normal: N } = g.attributes
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m)
      this.p.push(v.x, v.y, v.z)
      v.fromBufferAttribute(N, i).applyNormalMatrix(nm)
      this.n.push(v.x, v.y, v.z)
      this.c.push(k.r, k.g, k.b)
      this.k.push(kind)
    }
    return this
  }
  // A piece of tube between two angles, from radius to radius along z
  shell(c, kind, a, b, z0, z1, r0, r1 = r0, cuts = 16, rows = 1) {
    const p = [],
      n = [],
      slope = (r0 - r1) / (z1 - z0),
      at = (i, j) => {
        const t = a + ((b - a) * i) / cuts,
          z = lerp(z0, z1, j / rows),
          r = lerp(r0, r1, j / rows)
        return [cos(t) * r, sin(t) * r, z, cos(t), sin(t), slope]
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cuts; i++)
        for (const [u, v] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ]) {
          const q = at(i + u, j + v)
          p.push(...q.slice(0, 3))
          n.push(...q.slice(3))
        }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    return this.put(g, c, kind)
  }
  box(c, kind, p, s, r) {
    return this.put(new T.BoxGeometry(...s), c, kind, p, r)
  }
  // Something sitting on the hull at an angle, length along z
  on(c, kind, a, r, z, s, tilt = 0) {
    return this.box(c, kind, [cos(a) * r, sin(a) * r, z], s, [tilt, 0, a])
  }
  hoop(c, kind, z, r, w, d, cuts = 72) {
    // square section: w along the radius, d along z
    this.shell(c, kind, 0, TAU, z - d / 2, z + d / 2, r + w, r + w, cuts)
    for (const s of [-1, 1])
      this.put(new T.RingGeometry(r, r + w, cuts), c, kind, [0, 0, z + (s * d) / 2], [0, s < 0 ? PI : 0, 0])
    return this
  }
  mesh(mat) {
    const g = new T.BufferGeometry()
    for (const [k, a, n] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['tone', this.c, 3],
      ['kind', this.k, 1],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(a, n))
    const m = new T.Mesh(g, mat)
    m.frustumCulled = false
    return m
  }
}
const SHADE = {
  vertexShader: `
  attribute vec3 tone;attribute float kind;varying vec3 vO,vN,vW,vC;varying float vK;uniform mat4 back;varying vec3 vE;
  void main(){vO=position;vN=normal;vC=tone;vK=kind;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vE=(back*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `
  varying vec3 vO,vN,vW,vC,vE;varying float vK;uniform vec3 sun,jove;uniform float night,time;uniform mat3 turn;
  float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*13.7);}
  const float H=${H.toFixed(4)},LAND=${((LAND / TAU) * 3).toFixed(4)};
  float third(vec2 p){return fract((atan(p.x,-p.y)/6.28319)*3.+LAND*.5);}                  // 0 to LAND is ground, the rest glass
  vec3 around(vec3 R){                                                        // black sky, the sun, and Jupiter as a wide warm lamp
    float s=max(0.,dot(R,sun)),j=dot(R,jove);
    return vec3(.012,.015,.024)+vec3(.62,.44,.28)*smoothstep(.55,.95,j)*(.6+.4*sin(R.y*26.+R.x*3.))+vec3(9.,8.6,7.8)*smoothstep(.9965,.9995,s)+vec3(.5,.47,.42)*pow(s,24.);
  }
  // The valley on the far side, a lit town by night. p on the inside wall
  vec3 town(vec3 p,float px){
    float sect=third(p.xy),strip=floor(fract(atan(p.x,-p.y)/6.28319+LAND/6.)*3.);
    float w=.004+px;
    if(sect>LAND){float w_=(sect-LAND)/(1.-LAND)*3.,b=max(smoothstep(.40,.47,abs(fract(w_)-.5)),smoothstep(.40,.47,abs(fract(p.z*3.913)-.5)));return mix(vec3(.010,.013,.02),vec3(.09,.092,.095)*(1.-.8*night),b);}
    vec2 g=vec2(sect/LAND*1.333,p.z);                                           // across and along the strip, in radii
    float river=abs(g.x-.92-.10*sin(g.y*1.9+strip*2.)-.04*sin(g.y*4.6)),edge=min(g.x,1.333-g.x);
    vec3 grass=mix(vec3(.065,.13,.030),vec3(.12,.19,.055),h(floor(g*31.)));grass=mix(grass,vec3(.035,.085,.022),step(.62,h(floor(g*17.+3.))));
    vec2 b=g*vec2(9.,7.),f=fract(b)-.5,id=floor(b);float house=step(.38,h(id+strip*7.))*smoothstep(.36,.30,max(abs(f.x)*1.25,abs(f.y)))*smoothstep(.05,.09,edge)*smoothstep(.07,.10,river);
    vec3 roof=mix(vec3(.42,.20,.13),vec3(.34,.34,.36),step(.5,h(id+9.)));roof=mix(roof,vec3(.55,.50,.42),step(.8,h(id+4.)));
    float road=smoothstep(.055,.03,abs(f.y)-.0)*0.+smoothstep(.45,.48,max(abs(f.x),abs(f.y)));
    float far=clamp(px*30.,0.,1.);
    vec3 day=mix(mix(grass,vec3(.10,.10,.105),road*.8),roof,house);day=mix(day,vec3(.05,.10,.14),smoothstep(.055,.045,river));day=mix(day,vec3(.13,.15,.08),far*.7)*1.9;
    // Night: a lamp at every crossing, a porch at every door, and the main street brighter than the rest
    vec2 c=abs(f)-.5;float lamp=exp(-dot(c,c)*mix(420.,26.,far))*mix(1.,.16,far),porch=house*step(.35,h(id+21.))*exp(-dot(f-vec2(.12,.2),f-vec2(.12,.2))*mix(170.,20.,far))*mix(.9,.25,far);
    float main_=exp(-pow((g.x-.667+.42*step(.5,strip))*30.,2.))*(.5+.5*far)*(.55+.45*sin(g.y*44.)*(1.-far));
    float glow_=smoothstep(.04,.10,river)*smoothstep(.0,.08,edge);
    vec3 dark=vec3(.006,.010,.012)+glow_*(vec3(2.6,1.55,.62)*(lamp+.9*main_)+vec3(2.5,1.75,.95)*porch)+vec3(.35,.22,.10)*smoothstep(.055,.03,river)*.25;
    return mix(day,dark*(1.+1.2*(1.-night)),night);
  }
  vec3 inside(vec3 o,vec3 d,float px){
    float A=dot(d.xy,d.xy),B=dot(o.xy,d.xy),C=dot(o.xy,o.xy)-.985,t=(-B+sqrt(max(0.,B*B-A*C)))/max(A,1e-5);
    float cap=((d.z>0.?H+.12:-H)-o.z)/(abs(d.z)<1e-4?1e-4:d.z);
    if(cap>0.&&cap<t){                                                        // an end: the terraces round the hub, or out through the great window
      vec2 e=(o+d*cap).xy;float r=length(e);if(d.z<0.)return mix(vec3(.008,.010,.016),vec3(.06,.055,.05),step(${EYE.toFixed(3)},r));
      float step_=floor(r*7.)/7.,a=atan(e.y,e.x);vec2 k=vec2(a*(6.+step_*14.),r*7.);float light=step(.45,h(floor(k)))*exp(-dot(fract(k)-.5,fract(k)-.5)*22.);
      return mix(mix(vec3(.10,.15,.05),vec3(.32,.26,.2),fract(r*7.)),vec3(.008,.011,.012)+vec3(2.6,1.7,.8)*light,night);
    }
    float fade=exp(-t*.10);return town(o+d*t,px*t)*fade+mix(vec3(.10,.13,.17),vec3(.030,.021,.013),night)*(1.-fade);
  }
  void main(){
    vec3 No=normalize(vN),N=normalize(turn*No),E=normalize(cameraPosition-vW),d=normalize(vO-vE);if(dot(N,E)<0.){N=-N;No=-No;}
    float m0=max(0.,dot(N,sun)),edge=pow(1.-max(0.,dot(N,E)),4.),px=length(fwidth(vO))*.55;vec3 c=vC,col,R=reflect(-E,N);
    vec3 fill=vec3(.42,.30,.20)*pow(max(0.,dot(N,jove)*.5+.5),2.)*.55+vec3(.012,.014,.02);
    float along=vO.z,arc=atan(vO.y,vO.x);
    if(vK<.5){                                                                // hull plates
      vec2 q=vec2(arc*7.64,along*5.);float cut=floor(1.+3.*h(floor(q)+5.));vec2 s=q*(h(floor(q)+2.)>.5?vec2(cut,1.):vec2(1.,cut)),i=floor(s)+floor(q)*7.,f=abs(fract(s)-.5);vec2 w=vec2(.012)+px*vec2(7.64,5.)*cut;
      float seam=max(smoothstep(.5-w.x*1.6,.5-w.x*.4,f.x)*min(1.,.022/w.x),smoothstep(.5-w.y*1.6,.5-w.y*.4,f.y)*min(1.,.022/w.y)),tone_=h(i),fine=h(floor(q*vec2(9.,7.)));
      c*=mix(.84,1.06,tone_)*mix(.93,1.05,mix(fine,.5,clamp(px*60.,0.,1.)));c*=1.-.62*seam;c=mix(c,vec3(.55,.24,.07),step(.988,tone_)*.6);
      c*=1.-.22*smoothstep(.3,1.,h(vec2(i.x,floor(along*2.)))*fract(along*2.));
      col=c*(vec3(4.1,3.9,3.5)*m0+fill)+around(R)*(.05+.35*edge)*(1.-seam);
      vec2 v=q*vec2(7.,18.);float win=step(.86,h(floor(q*vec2(1.,3.))+31.))*step(.25,h(floor(v)))*step(.32,fract(v.x))*step(.45,fract(v.y));
      col+=vec3(1.9,1.25,.6)*win*(.35+.65*night)*clamp(1.-px*30.,0.,1.);
    }else if(vK<1.5||vK>4.5){                                                 // glass, with the valley behind it
      float bar;
      if(vK<1.5){vec2 q=abs(fract(vec2((third(vO.xy)-LAND)/(1.-LAND)*6.,along*7.826))-.5);vec2 w=vec2(.035,.045)+px*vec2(7.,8.);bar=max(smoothstep(.5-w.x*1.4,.5-w.x*.5,q.x),smoothstep(.5-w.y*1.4,.5-w.y*.5,q.y))*clamp(.05/w.x,.35,1.);}
      else{float r=length(vO.xy),k=abs(fract(arc*3.8197)-.5)*r,v=abs(fract(r*14.)-.5),w=.05+px*14.;bar=smoothstep(.5-w,.5-w*.5,v)*.5*step(.06,r)*clamp(.06/w,0.,1.);}
      vec3 see=inside(vO,d,px*.8);see*=1.-.75*edge;
      col=mix(see*(1.45+.9*night*(1.-night)*2.+1.1*night*night),vec3(.16,.165,.17)*(vec3(2.6,2.45,2.2)*m0+fill),bar*.92)+around(R)*(.06+.75*edge)*(1.-bar);
    }else if(vK<2.5){                                                         // trusses, hoops, docks
      vec2 q=vO.xy*7.+vO.z*5.;c*=.82+.3*h(floor(q));
      col=c*(vec3(4.1,3.9,3.5)*m0+fill)+around(R)*(.18*c+.25*edge);
    }else if(vK<3.5){                                                         // mirrors
      vec3 r=around(R),q=vec3(abs(fract(vO.xyz*vec3(3.,3.,3.))-.5));float g=smoothstep(.485,.5,q.z);
      col=(r*.92+vec3(.010,.013,.02)+vec3(.35,.33,.30)*pow(max(0.,dot(R,sun)),6.))*mix(1.,.35,g)*(.93+.07*h(floor(vO.xy*3.)+floor(vO.z*3.)));
    }else{float on=c.r>c.g*1.8?step(.5,fract(time*.55)):1.;col=c*(.25+2.6*on);}
    col=1.-exp(-col*1.1);gl_FragColor=vec4(pow(col,vec3(.4545)),1.);
  }`,
}
export function buildStation(scene, sun, jove) {
  const k = new Kit(),
    r = random(12),
    root = new T.Group(),
    spin = new T.Group(),
    third = TAU / 3,
    down = -PI / 2,
    half = LAND / 2
  const white = 0xa9aca9,
    grey = 0x6d7278,
    dark = 0x2a2d31,
    rust = 0x7a3c17
  for (let s = 0; s < 3; s++) {
    const m = down + s * third,
      a = m - half,
      b = m + half // the first strip lies straight down, as the race sees it
    k.shell(white, HULL, a, b, -H, H, 1.05, 1.05, 22, 1)
    k.shell(0xffffff, GLASS, b, a + third, -H, H, 1.0, 1.0, 16, 1)
    for (const q of [a, b]) {
      // chunky longerons down both sides of every window
      k.on(grey, STEEL, q, 1.055, 0, [0.1, 0.085, LONG])
      for (let i = 0; i < 19; i++)
        k.on(dark, STEEL, q, 1.115, -H + 0.07 + (i * (LONG - 0.14)) / 18, [0.04, 0.12, 0.05])
    }
    // On the back of the land: a spine, radiators, tanks and pipes
    k.on(dark, STEEL, m, 1.075, 0, [0.05, 0.1, LONG * 0.97])
    k.on(rust, STEEL, m + 0.1, 1.065, 0, [0.025, 0.018, LONG * 0.94])
    for (let i = 0; i < 20; i++) {
      const z = -H + 0.16 + (i * (LONG - 0.32)) / 19,
        e = a + 0.16 + (LAND - 0.32) * r()
      k.on([grey, white, dark][i % 3], STEEL, e, 1.065 + 0.02 * r(), z, [
        0.05 + 0.05 * r(),
        0.07 + 0.13 * r(),
        0.06 + 0.09 * r(),
      ])
    }
    for (let i = 0; i < 4; i++) {
      const z = -H + 0.42 + i * 0.58
      for (const e of [-0.36, 0.36]) {
        k.on(white, STEEL, m + e, 1.17, z, [0.18, 0.01, 0.34])
        k.on(dark, STEEL, m + e, 1.07, z, [0.05, 0.05, 0.38])
      }
    }
    for (let i = 0; i < 6; i++)
      k.on(i % 2 ? 0xffb347 : 0xff3a1c, LAMP, b + 0.02, 1.125, -H + 0.2 + i * 0.42, [0.014, 0.016, 0.016])
  }
  for (let i = 1; i < 10; i++)
    k.hoop(grey, STEEL, -H + (i * LONG) / 10, 0.995, i % 5 ? 0.03 : 0.065, i % 5 ? 0.018 : 0.036)
  // The great window in its wall: a flat pane, twelve spokes, three rings, a small dock in the middle
  k.put(new T.CircleGeometry(EYE, 72), 0xffffff, PORT, [0, 0, -H - 0.02], [0, PI, 0])
  k.put(new T.RingGeometry(EYE, 1.04, 72, 2), white, HULL, [0, 0, -H - 0.03], [0, PI, 0])
  k.hoop(white, HULL, -H + 0.02, 0.99, 0.17, 0.2)
  k.hoop(dark, STEEL, -H - 0.07, 0.99, 0.1, 0.07)
  k.hoop(rust, STEEL, -H + 0.15, 1.02, 0.155, 0.022)
  k.hoop(white, HULL, -H - 0.05, EYE - 0.012, 0.055, 0.08)
  k.hoop(grey, STEEL, -H - 0.035, 0.505, 0.013, 0.03)
  k.hoop(grey, STEEL, -H - 0.035, 0.272, 0.013, 0.03)
  for (let i = 0; i < 12; i++) {
    const a = down + (i * TAU) / 12
    k.on(grey, STEEL, a, (EYE + 0.05) / 2, -H - 0.035, [EYE - 0.05, 0.013, 0.035])
    k.on(grey, STEEL, a, 0.88, -H - 0.05, [0.3, 0.045, 0.05])
    k.on(0xfff0cf, LAMP, a + TAU / 24, 0.86, -H - 0.045, [0.03, 0.06, 0.014])
  }
  k.shell(grey, STEEL, 0, TAU, -H - 0.17, -H, 0.05, 0.055, 16)
  k.put(new T.CircleGeometry(0.05, 16), dark, STEEL, [0, 0, -H - 0.17], [0, PI, 0])
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU
    k.on(grey, STEEL, a, 1.17, -H + 0.02, [0.06, 0.06, 0.15])
  }
  // The hillside end from outside: three steps up to the docks. The docks do not turn with the rest
  k.hoop(white, HULL, H, 0.99, 0.14, 0.16)
  for (const [z0, z1, r0, r1] of [
    [H, H + 0.2, 1.03, 0.92],
    [H + 0.24, H + 0.42, 0.84, 0.7],
    [H + 0.45, H + 0.62, 0.62, 0.42],
  ]) {
    k.shell(white, HULL, 0, TAU, z0, z1, r0, r1, 56, 2)
    k.put(new T.RingGeometry(r1 - 0.12, r1, 56), grey, STEEL, [0, 0, z1])
    k.shell(dark, STEEL, 0, TAU, z1 - 0.02, z1 + 0.06, r1 - 0.09, r1 - 0.09, 48)
    const n = Math.round(r0 * 20)
    for (let i = 0; i < n; i++)
      k.on(0xffdca0, LAMP, (i / n) * TAU, (r0 + r1) / 2 + 0.008, (z0 + z1) / 2, [0.012, 0.05, 0.022], -0.45)
  }
  const fixed = new Kit(),
    z = H + 0.6
  fixed.shell(grey, STEEL, 0, TAU, z, z + 1.15, 0.3, 0.3, 24)
  fixed.hoop(white, HULL, z + 0.25, 0.3, 0.1, 0.22, 32)
  fixed.hoop(rust, STEEL, z + 0.5, 0.3, 0.07, 0.05, 32)
  fixed.hoop(white, HULL, z + 0.95, 0.3, 0.16, 0.18, 32)
  fixed.shell(dark, STEEL, 0, TAU, z + 1.15, z + 1.5, 0.22, 0.12, 16)
  fixed.box(grey, STEEL, [0, 0, z + 1.95], [0.03, 0.03, 0.9])
  fixed.box(0xff3a1c, LAMP, [0, 0, z + 2.42], [0.04, 0.04, 0.04])
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + 0.3
    fixed.on(grey, STEEL, a, 0.62, z + 0.95, [0.42, 0.07, 0.07])
    fixed.on(white, HULL, a, 0.88, z + 0.95, [0.16, 0.18, 0.46])
    fixed.on(dark, STEEL, a, 0.88, z + 1.22, [0.11, 0.12, 0.1])
    fixed.on(0xbfe4ff, LAMP, a, 0.965, z + 0.95, [0.01, 0.05, 0.34])
  }
  for (const s of [-1, 1]) {
    fixed.box(grey, STEEL, [s * 0.55, s * 0.2, z + 0.55], [0.7, 0.04, 0.04], [0, 0, s * 0.35 * s])
    fixed.put(
      new T.SphereGeometry(0.3, 24, 6, 0, TAU, 0, 1.0),
      white,
      STEEL,
      [s * 0.98, s * 0.36, z + 0.4],
      [PI / 2, 0, 0],
      [1, 1, 0.7]
    )
  }
  // Farm pods on a wide ring, held by three pairs of spokes
  const ring = 1.62,
    pods = 72,
    rz = H - 0.04
  k.hoop(grey, STEEL, rz, ring - 0.03, 0.06, 0.07, 96)
  for (let i = 0; i < pods; i++) {
    const a = (i / pods) * TAU
    k.put(
      new T.CylinderGeometry(0.048, 0.048, 0.2, 12),
      i % 8 ? white : grey,
      STEEL,
      [cos(a) * ring, sin(a) * ring, rz],
      [PI / 2, 0, 0]
    )
    k.put(
      new T.CylinderGeometry(0.038, 0.038, 0.014, 12),
      0xffc98a,
      LAMP,
      [cos(a) * ring, sin(a) * ring, rz - 0.104],
      [PI / 2, 0, 0],
      [0.6, 1, 0.6]
    )
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + PI / 12 + (i % 2 ? 0.02 : -0.02)
    k.on(grey, STEEL, a, 1.34, rz, [0.5, 0.028, 0.04])
    k.on(dark, STEEL, a, 1.15, rz, [0.09, 0.1, 0.13])
  }
  const uniforms = { sun: { value: sun }, jove, night: { value: 1 }, time: { value: 0 } },
    mat = () =>
      new T.ShaderMaterial({
        ...SHADE,
        side: T.DoubleSide,
        extensions: { derivatives: true },
        uniforms: { ...uniforms, back: { value: new T.Matrix4() }, turn: { value: new T.Matrix3() } },
      })
  spin.add(k.mesh(mat()))
  root.add(spin, fixed.mesh(mat()))
  // Three mirrors, hinged at the hub end, on trussed backs
  const wings = [0, 1, 2].map((s) => {
    const m = new Kit(),
      L = LONG * 1.02,
      w = 0.8
    m.box(0xffffff, MIRROR, [0, 0, -L / 2], [0.012, w, L])
    m.box(dark, STEEL, [0.02, 0, -L / 2], [0.02, w * 0.98, L * 0.99])
    for (const y of [-0.5, 0.5, 0]) m.box(grey, STEEL, [0.045, y * w, -L / 2], [0.06, 0.045, L])
    for (let i = 0; i <= 14; i++) m.box(grey, STEEL, [0.045, 0, (-i * L) / 14], [0.045, w, 0.03])
    for (let i = 0; i < 14; i++)
      m.box(
        grey,
        STEEL,
        [0.05, 0, (-(i + 0.5) * L) / 14],
        [0.018, 0.018, 0.44],
        [(i % 2 ? 1 : -1) * 1.14, 0, 0]
      )
    for (const y of [-0.42, 0.42]) m.box(dark, STEEL, [-0.02, y, -0.02], [0.16, 0.09, 0.12])
    for (const y of [-0.5, 0.5]) m.box(0xff3a1c, LAMP, [0.09, y, -L + 0.02], [0.02, 0.02, 0.02])
    const hinge = new T.Group(),
      arm = new T.Group(),
      mesh = m.mesh(mat())
    arm.add(mesh)
    hinge.add(arm)
    hinge.rotation.z = down + s * third + third / 2
    arm.position.set(1.16, 0, H + 0.02)
    spin.add(hinge)
    return arm
  })
  // Cables from the hub collar to the mirrors' middles would hide the glass, so the struts sit at the hinge
  scene.add(root)
  const inv = new T.Matrix4()
  const set = ({ night, open }) => {
    if (night !== undefined) uniforms.night.value = night
    if (open !== undefined) for (const a of wings) a.rotation.y = -open * 0.95
  }
  set({ night: 1, open: 0.78 })
  root.rotation.set(0.17, PI - 0.92, 0, 'YXZ')
  return {
    root,
    spin,
    set,
    uniforms,
    update(t, rate = 0.05) {
      uniforms.time.value = t
      spin.rotation.z = t * rate
      root.updateMatrixWorld()
      root.traverse((o) => {
        if (o.isMesh) {
          const u = o.material.uniforms
          u.back.value.copy(inv.copy(o.matrixWorld).invert())
          u.turn.value.getNormalMatrix(o.matrixWorld)
        }
      })
    },
  }
}
