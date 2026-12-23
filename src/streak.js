// The road under the wheels draws into lines, along the way it really runs below the camera, and only the road and the ground: karts, posts,
// rails and sky stay as sharp as they are. Done where the ground takes its colour from its textures, so there is no pass over the picture.
//   streak(scene)            once for every scene, before it is drawn      run(p,power)   every picture. power 0..1, 0 costs nothing
import * as T from 'three'
const uRun = { value: new T.Vector2() },
  OPEN = 0.0135 // s the shutter is open at full power
const GROUND = /^(road|shoulder|ground|deck)\d/
const HEAD = `uniform vec2 uRun;varying vec2 vAt;vec2 gRun;
  // How many pixels the ground runs over the picture while the shutter is open
  void runs(){vec2 a=dFdx(vAt),b=dFdy(vAt);float k=a.x*b.y-a.y*b.x;gRun=abs(k)>1e-10?vec2(uRun.x*b.y-uRun.y*b.x,a.x*uRun.y-a.y*uRun.x)/k:vec2(0.);float n=length(gRun);gRun*=min(1.,140./max(n,1.));}
  vec4 runTex(sampler2D m,vec2 uv){
    vec2 x=dFdx(uv),y=dFdy(uv);float n=length(gRun);
    if(n<1.5)return texture2D(m,uv);
    vec2 way=x*gRun.x+y*gRun.y,step=way*max(.2,1./n),thin=(y*gRun.x-x*gRun.y)/n;vec4 c=vec4(0.);
    for(int i=0;i<5;i++)c+=textureGrad(m,uv+way*(float(i)-2.)*.2,step,thin);
    return c*.2;
  }
`
export function streak(scene) {
  const seen = new Set()
  scene.traverse((o) => {
    const m = o.material
    if (!m?.name || seen.has(m) || m.userData.runs || !GROUND.test(m.name)) return
    seen.add(m)
    const before = m.onBeforeCompile,
      key = m.customProgramCacheKey.call(m)
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r)
      s.uniforms.uRun = uRun
      s.vertexShader =
        'varying vec2 vAt;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xz;'
        )
      s.fragmentShader =
        HEAD +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            T.ShaderChunk.map_fragment.replace('texture2D( map,', 'runTex( map,')
          )
          .replaceAll('texture2D(uGrain,', 'runTex(uGrain,')
          .replace(/void main\(\)\s*\{/, 'void main() {runs();')
    }
    m.customProgramCacheKey = () => 'runs' + key
    m.userData.runs = true
    m.needsUpdate = true
  })
}
export function run(p, power) {
  uRun.value.set(p.vx, p.vz).multiplyScalar(OPEN * power)
}
