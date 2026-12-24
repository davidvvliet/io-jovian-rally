// Juniper Heights: Jupiter from near by, 101 degrees wide. One looks down on him from a little south of his equator: belts, zones, the Great Red Spot, the string of white ovals.
//   const J=giant(run)     two pictures of the side that faces the town, painted once by the graphics card: flow (how the wind has carried the clouds, 1024) and marks (spots, ovals, festoons, 1024),
//                          and the colours from pole to pole (belt). The edges of the belts and all fine clouds are worked out for every dot of the screen, so they stay sharp however near one is
//   GAZE                   GLSL: vec3 Jove(vec3 p) the colour of the clouds at p on the ball, squared. Wants sampler2D flow,marks,belt,uGrain
import * as T from 'three'
const { sin, cos, hypot, sqrt, PI } = Math,
  f = (x, n = 5) => (x < 0 ? `(${x.toFixed(n)})` : x.toFixed(n)),
  v3 = (a) => `vec3(${a.map((x) => f(x)).join(',')})`
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  add = (...l) => [0, 1, 2].map((i) => l.reduce((s, [a, k]) => s + a[i] * k, 0)),
  unit = (a) => add([a, 1 / hypot(...a)])
// jupiter: towards him from the town. sun: the light. Both in the frame of the stars, as wonders-juniper.js has them
export const TOWARDS = [
    sin((140 * PI) / 180) * sin((48 * PI) / 180),
    -cos((140 * PI) / 180) * sin((48 * PI) / 180),
    -cos((48 * PI) / 180),
  ],
  SUN = unit([-0.821, -0.478, -0.311])
const V = TOWARDS.map((x) => -x),
  SOUTH = 0.2,
  LEAN = 0.03,
  m = dot(V, SUN),
  al = (SOUTH - m * LEAN) / (1 - m * m),
  be = LEAN - m * al,
  up = unit(cross(V, SUN)),
  AXIS = add([V, al], [SUN, be], [up, sqrt(1 - al * al - be * be - 2 * al * be * m)]) // his axis stands upright to the sun, but for some two degrees
const EAST = unit(cross(AXIS, V)),
  FRONT = cross(EAST, AXIS),
  NORTH = cross(V, EAST),
  CAP = 0.66,
  SIDE = dot(SUN, EAST) < 0 ? -1 : 1
// from his south pole (+1, sine of the latitude) to the north pole (-1)
const BELTS = [
  [-1, 0x766a5c],
  [-0.8, 0x8a7a66],
  [-0.7, 0xbcab8b],
  [-0.62, 0xa08a6c],
  [-0.55, 0x85695a],
  [-0.505, 0xb3937a],
  [-0.46, 0xe0d3b8],
  [-0.375, 0xece2cd],
  [-0.335, 0xe0c8a6],
  [-0.318, 0xb07c58],
  [-0.29, 0x8c5a43],
  [-0.255, 0x9c6447],
  [-0.225, 0xad7656],
  [-0.205, 0xd0a57e],
  [-0.17, 0xe3cfab],
  [-0.13, 0xf1e8d4],
  [-0.04, 0xe6d8ba],
  [0.0, 0xdcc8a4],
  [0.03, 0xebdfc4],
  [0.1, 0xefe4cb],
  [0.135, 0xdcbd96],
  [0.155, 0xb48058],
  [0.18, 0x935e45],
  [0.215, 0xb58462],
  [0.24, 0xa06a4c],
  [0.275, 0x8d5a44],
  [0.3, 0xc09a76],
  [0.33, 0xe4cfac],
  [0.4, 0xefe4ce],
  [0.445, 0xdfcbaa],
  [0.465, 0xae8a6b],
  [0.5, 0x9b775d],
  [0.52, 0xcfb996],
  [0.565, 0xdccdb0],
  [0.59, 0xa68c72],
  [0.63, 0x8c745f],
  [0.67, 0xb09c80],
  [0.72, 0x8f7c67],
  [0.78, 0x786a5a],
  [0.9, 0x675b4e],
  [1.01, 0x60564b],
]
// what turns: longitude, latitude, how far it reaches either way, which way round, and its two colours. Longitude 0 is the middle of what one sees, SIDE where the sun comes from
const RED = [SIDE * 0.2, 0.34],
  W = [0.93, 0.88, 0.76],
  B = [0.42, 0.25, 0.17]
const SPOTS = [
  [...RED, 0.125, 0.062, 1, [0.7, 0.36, 0.25], [0.82, 0.56, 0.42]],
  ...[-0.86, -0.52, -0.2, 0.13, 0.47, 0.83].map((x, i) => [
    x + 0.05 * sin(i * 4.1),
    0.548 + 0.006 * sin(i * 9),
    0.052 + 0.01 * sin(i * 5),
    0.033,
    1,
    W,
    [0.8, 0.66, 0.48],
  ]),
  [RED[0] - SIDE * 0.42, 0.418, 0.045, 0.022, 1, W, [0.84, 0.72, 0.54]],
  [-0.3, -0.302, 0.075, 0.0125, -1, B, [0.34, 0.19, 0.13]],
  [0.36, -0.298, 0.06, 0.0115, -1, B, [0.34, 0.19, 0.13]],
  [-0.72, -0.305, 0.05, 0.011, -1, B, [0.34, 0.19, 0.13]],
  [0.02, -0.425, 0.04, 0.022, -1, W, [0.84, 0.72, 0.54]],
  [0.62, -0.42, 0.034, 0.02, -1, W, [0.84, 0.72, 0.54]],
]
const PLACE = `
float n2(vec2 p){return F(p+64.,512.)*2.-1.;}
vec2 place(){vec2 P=(u*2.-1.)*${f(CAP)};float z=sqrt(max(1.-dot(P,P),0.));return vec2(atan(P.x,z*${f(sqrt(1 - SOUTH * SOUTH))}-P.y*${f(SOUTH)}),z*${f(SOUTH)}+P.y*${f(sqrt(1 - SOUTH * SOUTH))});}
// Where the clouds at q came from. Every spot winds up what lies round it, and the belts part before it; in the belts the wind is ragged, in the wake of the red spot most of all
vec2 carried(vec2 q){
  float line=0.;
  ${SPOTS.map(([x, y, a, b, way], i) => `{vec2 R=vec2(${f(a)},${f(b)}),d=(q-vec2(${f(x)},${f(y)}))/R;float r=length(d),w=${f(way * (i ? 3.2 : 2.6))}*exp(-r*r*1.1),c=cos(w),s=sin(w);line-=(q.y-${f(y)})*.92*exp(-pow(r/1.32,4.));q+=(vec2(c*d.x-s*d.y,s*d.x+c*d.y)-d)*R*smoothstep(3.,1.6,r);}`).join('\n  ')}
  float belt_=max(exp(-pow((q.y-.225)/.085,2.)),exp(-pow((q.y+.262)/.070,2.))),cold=smoothstep(.44,.60,abs(q.y)),far_=(q.x-${f(RED[0])})*${f(-SIDE, 1)},wake=smoothstep(.10,.24,far_)*smoothstep(1.15,.45,far_)*exp(-pow((q.y-.235)/.055,2.)),turb=.30+.55*belt_+.75*cold+1.5*wake;
  vec2 w=vec2(n2(q*vec2(4.,15.)),n2(q*vec2(4.,15.)+31.));q+=vec2(.060,.0085)*w;
  q.y+=.0055*sin(q.x*31.+4.*w.x)*exp(-pow((q.y-.146)/.020,2.))+.0070*sin(q.x*24.+5.*w.y)*exp(-pow((q.y+.212)/.024,2.));
  w=vec2(n2(q*vec2(15.,44.)+7.),n2(q*vec2(15.,44.)+53.));q+=vec2(.030,.0125)*w*turb;
  w=vec2(n2(q*vec2(46.,110.)+3.),n2(q*vec2(46.,110.)+91.));q+=vec2(.0105,.0052)*w*turb;
  return q+vec2(0.,line);
}
`
export function giant(run) {
  const N = 1024,
    o = { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 8 },
    strip = new Uint8Array(N * 4)
  for (let i = 0, k = 0; i < N; i++) {
    const y = ((i + 0.5) / N) * 2 - 1
    while (k < BELTS.length - 2 && y >= BELTS[k + 1][0]) k++
    let t = (y - BELTS[k][0]) / (BELTS[k + 1][0] - BELTS[k][0])
    t = t * t * (3 - 2 * t)
    ;[16, 8, 0].forEach((s, q) => {
      const a = (BELTS[k][1] >> s) & 255,
        b = (BELTS[k + 1][1] >> s) & 255
      strip[i * 4 + q] = a + (b - a) * t
    })
    strip[i * 4 + 3] = 255
  }
  const belt = new T.DataTexture(strip, N, 1)
  belt.minFilter = belt.magFilter = T.LinearFilter
  belt.needsUpdate = true
  const flow = new T.WebGLRenderTarget(N, N, { ...o, type: T.HalfFloatType, format: T.RGFormat }),
    marks = new T.WebGLRenderTarget(N, N, o)
  run(flow, PLACE + 'void main(){vec2 q=place();gl_FragColor=vec4(carried(q)-q,0.,1.);}')
  // premultiplied: colour times how much of it there is
  run(
    marks,
    PLACE +
      `void main(){
    vec2 q=place(),g=carried(q);vec3 c=vec3(0.);float a=0.,e;
    // Blue-grey hooks hang from the northern belt into the bright zone at the equator: there one looks down between the clouds
    {float t=clamp((g.y+.215)/.115,0.,1.),h=g.x*7.6+2.1*t*t+.6*n2(vec2(g.x*3.,9.)),s_=abs(fract(h)-.5)*2.;e=smoothstep(.62+.30*t,.96,s_+.16*n2(g*vec2(24.,70.)))*smoothstep(0.,.10,t)*smoothstep(1.,.45,t)*.62;c=mix(c,vec3(.36,.41,.47),e);a=mix(a,1.,e);}
    ${SPOTS.map(
      (
        [x, y, A, b, way, in_, out],
        i
      ) => `{vec2 d=(q-vec2(${f(x)},${f(y)}))/vec2(${f(A)},${f(b)});float r=length(d)+.07*n2(q*vec2(40.,90.)),t=atan(d.y,d.x)*${f(way, 1)}+r*${i ? '5.' : '9.'};
      vec3 k=mix(${v3(in_)},${v3(out)},smoothstep(${i ? '.45,1.' : '.35,.95'},r));k*=1.+.16*sin(t*2.+3.*n2(d*2.3))*smoothstep(.1,.5,r);${i ? '' : `k=mix(k,vec3(.95,.84,.66),smoothstep(.90,1.02,r));k=mix(k,vec3(.56,.30,.21),.55*exp(-r*r*7.));`}e=smoothstep(${i ? '1.06,.84' : '1.20,1.04'},r)*${i ? '.92' : '1.'};c=mix(c,k,e);a=mix(a,1.,e);}`
    ).join('\n    ')}
    gl_FragColor=vec4(c,a);}`
  )
  // Leaving the map disposes of the textures in the materials. These two belong to targets, and only the target lets go of them
  for (const t of [flow, marks]) t.texture.addEventListener('dispose', () => t.dispose())
  return { flow: flow.texture, marks: marks.texture, belt }
}
export const GAZE = `uniform sampler2D flow,marks,belt;
vec3 Jove(vec3 p){
  vec2 at=vec2(dot(p,${v3(EAST)}),dot(p,${v3(NORTH)}))/${f(2 * CAP)}+.5,q=vec2(atan(dot(p,${v3(EAST)}),dot(p,${v3(FRONT)})),dot(p,${v3(AXIS)})),X=dFdx(at),Y=dFdy(at),Qx=dFdx(q),Qy=dFdy(q);
  q+=textureGrad(flow,at,X,Y).rg;
  // clouds drawn out along the wind, ten times as long as they are wide, in two sizes
  const vec2 A=vec2(.42,3.1),B=vec2(1.7,10.),C=vec2(7.,34.);
  float a=textureGrad(uGrain,q*A,Qx*A*.6,Qy*A*.6).a-.5,b=textureGrad(uGrain,q*B+vec2(.37,.11+.05*a),Qx*B*.6,Qy*B*.6).a-.5,d=textureGrad(uGrain,q*C+vec2(.1+.3*b,.7),Qx*C*.6,Qy*C*.6).a-.5,line=q.y+.013*a+.0055*b+.0016*d;
  vec3 c=textureLod(belt,vec2(line*.5+.5,.5),0.).rgb;float f_=.30*a+.34*b+.26*d;
  c*=1.+f_;c=mix(c,vec3(.95,.91,.83),smoothstep(.08,.34,a+.5*b+.3*d)*.40*smoothstep(.40,.75,c.g));
  vec4 k=textureGrad(marks,at,X,Y);c=c*(1.-k.a)+k.rgb*(1.+.8*f_);
  return c*c;
}
`
