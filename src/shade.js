// One clear dark shape under each kart, in one quad.
//   shade=kartShade(parent,id,cast,own)      a mesh to use like the one of mesh.js: position, rotation, visible, material.opacity
// The kart is looked at from above once: where it begins and ends above every point (each kart has its own outline, all copies of one kart share it).
// The shader then asks, for a point on the road, whether the way to the sun passes through something. So the shape is joined to the wheels,
// grows long to the side when the sun is low, and slides away and softens in a jump, and the kart itself is not drawn a second time.
import * as T from 'three'
const W = 112,
  H = 168,
  X = 2,
  Z = 3,
  TOP = 2.1 // points of the picture, half its size in metres, and the height that counts as full
const HUB = [
    [-1.31, -1.334],
    [1.31, -1.334],
    [-1.31, 1.334],
    [1.31, 1.334],
  ],
  tops = {}
export function outline(id, cast) {
  if (tops[id]) return tops[id]
  const pos = cast.attributes.position,
    rig = cast.attributes.rig,
    ix = cast.index,
    { start, count } = cast.drawRange,
    h = new Float32Array(W * H),
    low = new Float32Array(W * H).fill(TOP),
    p = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  for (let i = start; i < Math.min(ix.count, start + count); i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = ix.getX(i + k),
        hub = HUB[Math.round(rig.getX(v)) - 4] // a wheel is stored round its own hub
      p[k * 3] = ((pos.getX(v) + (hub ? hub[0] : 0) + X) / X / 2) * W
      p[k * 3 + 1] = ((pos.getZ(v) + (hub ? hub[1] : 0) + Z) / Z / 2) * H
      p[k * 3 + 2] = pos.getY(v)
    }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p,
      d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(d) < 1e-6) continue
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)),
      x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))),
      y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)),
      y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)))
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const u = ((bx - x - 0.5) * (cy - y - 0.5) - (cx - x - 0.5) * (by - y - 0.5)) / d,
          v = ((cx - x - 0.5) * (ay - y - 0.5) - (ax - x - 0.5) * (cy - y - 0.5)) / d,
          w = 1 - u - v
        if (u > -0.02 && v > -0.02 && w > -0.02) {
          const q = u * az + v * bz + w * cz,
            o = y * W + x
          if (q > h[o]) h[o] = q
          if (q < low[o]) low[o] = q
        }
      }
  }
  // Treads and thin tubes would make a fringe: both pictures are smoothed by a hand's width
  const soft = (a) => {
    for (let n = 0; n < 2; n++) {
      const b = a.slice()
      for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) {
          const o = y * W + x
          a[o] = (b[o] * 2 + b[o - 1] + b[o + 1] + b[o - W] + b[o + W]) / 6
        }
    }
  }
  soft(h)
  soft(low)
  const a = new Uint8Array(W * H * 2)
  for (let i = 0; i < W * H; i++) {
    a[i * 2] = 255 * Math.min(1, h[i] / TOP)
    a[i * 2 + 1] = 255 * Math.min(1, Math.max(0, low[i] / TOP))
  }
  const t = new T.DataTexture(a, W, H, T.RGFormat)
  t.minFilter = t.magFilter = T.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return (tops[id] = t)
}
const VERT = `
  uniform vec3 beam;uniform float lift;varying vec2 vAt;flat varying vec2 vWay;
  #include <fog_pars_vertex>
  void main(){
    vec3 b=transpose(mat3(modelMatrix))*beam;vec2 way=b.xy/max(.3,b.z);        // how far a shadow runs per metre of height, on the road
    vWay=way;vec2 p=position.xy;vAt=p;
    vec4 mvPosition=viewMatrix*(modelMatrix*vec4(p-way*lift,0.,1.));
    gl_Position=projectionMatrix*mvPosition;
    // A little nearer for the depth test, or the crown of the road would cut into it
    vec4 q=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.2,.14/max(.1,-mvPosition.z))),1.);gl_Position.z=q.z/q.w*gl_Position.w;
    #include <fog_vertex>
  }`
const FRAG = `
  uniform sampler2D top;uniform vec3 tone;uniform float weight,fade,lift;varying vec2 vAt;flat varying vec2 vWay;
  #include <fog_pars_fragment>
  // How deep a point h metres up lies inside the kart. High parts slide only a third as far, or the wings would trail behind as loose shapes
  float inside(float h){vec2 p=vAt+vWay*(h-.68*max(0.,h-.75)),q=texture2D(top,vec2(.5+p.x/${(X * 2).toFixed(1)},.5-p.y/${(Z * 2).toFixed(1)})).rg*${TOP.toFixed(1)};return min(q.r-h,h+.30-q.g);}
  void main(){
    float s=-1.;for(int i=0;i<8;i++)s=max(s,inside(.10+float(i)*.25));
    float w=fwidth(s)*.7+min(.16,.03+lift*.05),a=smoothstep(-w,w,s)*weight*fade;
    #ifdef USE_FOG
      a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
    #endif
    if(a<.004)discard;
    gl_FragColor=vec4(tone,a);
    #include <colorspace_fragment>
  }`
export function kartShade(parent, id, cast, own) {
  const m = new T.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
  })
  // The dark is coloured: what is left is the light of the open sky
  const h = own.high.value,
    l = Math.max(h.x, h.y, h.z, 0.01),
    tone = { value: new T.Vector3(h.x / l, h.y / l, h.z / l).multiplyScalar(0.008) }
  const u = (m.uniforms = {
    ...T.UniformsUtils.clone(T.UniformsLib.fog),
    top: { value: outline(id, cast) },
    tone,
    beam: own.beam,
    fade: own.fade,
    weight: { value: 0.8 },
    lift: { value: 0 },
  })
  m.color = new T.Color() // view.js and kart.js set one: it has no say here
  const mesh = new T.Mesh(new T.PlaneGeometry(6.4, 8), m)
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = -2
  mesh.userData.raw = true
  // In a jump it grows paler, but never so pale that one could not see where the landing will be. dark: how strong shadows are on this course
  mesh.onBeforeRender = () => {
    u.weight.value = Math.min(
      0.84,
      Math.max(own.dark.value * 1.32, 0.5 * Math.min(1, (own.dark.value * (1 + 0.45 * u.lift.value)) / 0.64))
    )
  }
  mesh.lift = (y) => {
    u.lift.value = Math.max(0, y)
  }
  parent.add(mesh)
  return mesh
}
