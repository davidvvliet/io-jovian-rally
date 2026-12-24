// Juniper Heights: the karts in the glass of the road. The same model once more, folded about the deck in the vertex shader and pulled
// up to the depth of the glass, so the steel below cannot cut it. Two small draws a kart (three with flames), and only while it is on the glass.
//   const m=mirrors(scene,c); m.draw(cars,race)
import * as T from 'three'
import { over, GLASS } from './juniper.js'
const FOLD = `
uniform vec3 at,up;varying float vH,vLook;
vec3 folded(vec3 v){
  vec3 p=transpose(mat3(viewMatrix))*v+cameraPosition,n=normalize(up);float h=dot(p-at,n),e=max(dot(cameraPosition-at,n),.3);p-=2.*h*n;vH=h;
  vec3 d=rollView(mat3(viewMatrix)*(p-cameraPosition));vLook=e/max(length(p-cameraPosition),.1);
  return d*mix(e/(e+max(h,0.)),1.,.02)*1.0012;                                       // on the screen where it was, but as near as the glass
}
`
const BODY = `
varying vec4 vRgb;varying vec3 vTurn;varying float vH,vLook;uniform float fade;
void main(){
  if(fade<.6||vH<-.05)discard;
  vec3 c=vRgb.rgb*(.55+.45*abs(normalize(vTurn).z))*mix(.6,1.,vRgb.a);c=inTown(c,0.,0.);
  float a=(.13+.62*pow(1.-clamp(vLook,0.,1.),2.5))*exp(-max(vH,0.)*.42);gl_FragColor=vec4(c*a,a);
}`
export function mirrors(scene, c) {
  let made = []
  const drop = () => {
    for (const k of made)
      for (const m of k.list) {
        scene.remove(m)
        m.material.dispose()
      }
    made = []
  }
  const build = (k) => {
    const [mesh, , jet] = k.body.children,
      list = [],
      add = (o, order, opts, frag) => {
        const own = o.material
        if (!own.vertexShader?.includes('.xyz=rollView(')) return
        const m = new T.ShaderMaterial({
          name: 'mirror',
          fog: own.fog,
          vertexShader: own.vertexShader
            .replace(/(\w+)\.xyz=rollView\(\1\.xyz\);/, '$1.xyz=folded($1.xyz);')
            .replace(
              'void main(){',
              FOLD + 'varying vec3 vTurn;\nvoid main(){vTurn=mat3(modelMatrix)*normal;'
            ),
          fragmentShader: frag(own.fragmentShader),
          transparent: true,
          side: T.DoubleSide,
          ...opts,
        })
        m.uniforms = own.uniforms
        const q = new T.Mesh(o.geometry, m)
        q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false
        q.matrixWorld = o.matrixWorld
        q.frustumCulled = false
        q.userData.far = true
        q.renderOrder = order
        q.name = 'mirror'
        q.visible = false
        scene.add(q)
        list.push(q)
      }
    const head = (s) => s.slice(0, s.indexOf('#define sat(x)')),
      blend = { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }
    add(mesh, 0.5, { colorWrite: false, depthWrite: true }, (s) => head(s) + BODY) // first the shape alone, so the front of it covers the back
    add(mesh, 0.6, { depthWrite: false, depthFunc: T.LessEqualDepth, ...blend }, (s) => head(s) + BODY)
    if (jet)
      add(jet, 0.7, { depthWrite: false, blending: T.AdditiveBlending }, (s) =>
        s.replace(/}\s*$/, 'gl_FragColor.rgb*=.42;}')
      )
    return { k, list }
  }
  return {
    draw(cars, race) {
      const all = race ? [race.player, ...race.cars] : []
      if (made.some((m, i) => m.k !== cars[i])) drop()
      for (let i = 0; i < all.length; i++) {
        const k = cars[i],
          on =
            !!k?.root.visible &&
            Math.abs(all[i].side) < 500 &&
            over(c, ((all[i].s % c.len) + c.len) % c.len, GLASS)
        if ((on || race.count > 0) && !made[i]) {
          for (let j = made.length; j <= i; j++) made.push(build(cars[j]))
        }
        if (made[i]) for (const m of made[i].list) m.visible = on
      }
    },
    dispose: drop,
  }
}
