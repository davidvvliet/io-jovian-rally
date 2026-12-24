// Juniper Heights, the world outside the hull: the deck that hangs under the town, its ribs with lamps, the skin of the hull overhead, the outer face of the end wall,
// the tether with its net, and the second airlock, which leads up through the lawn. Where the strips run is in the route book (hull, tether, net), `out` says which piece is outside.
//   const o=outside(c,u)     null without these strips. o.list: meshes. o.look(cam): 0..1, how far the eye is outside. o.see(cam,out,e,tx,ty): only what is in view gets drawn
// It is the same flat plan as the town, rolled up in the shader: outside is y below -10.4 or beyond the end wall. juniper-light.js knows what light there is
import * as T from 'three'
import { R as RING, TURN, END, LAND, roll } from './juniper.js'
import { matter } from './juniper-light.js'
import { Net, DROP, steelOf } from './juniper-steel.js'
import { DOOR } from './juniper-door.js'
import { lock, LOCK } from './juniper-lock.js'
import { ways, away, locks, COVER, LIP } from './juniper-ways.js'
import { backstop } from './juniper-sails.js'
import { curtains } from './juniper-curtain.js'
const { sin, cos, abs, min, max, hypot, floor, round, ceil, PI } = Math,
  mix = (a, b, k) => a + (b - a) * k,
  f = (x, n = 4) => x.toFixed(n),
  UP = 0.32
export const SKIN = -12.3 // the plates of the hull, below the frames of the windows
const CREAM = [0.46, 0.4, 0.3],
  DARK = [0.085, 0.092, 0.1],
  TEAL = [0.055, 0.23, 0.22],
  SUN = [0.66, 0.33, 0.045],
  GREY = [0.17, 0.175, 0.18],
  LAMP = [3, 2, 1] // more than 1: it shines
const SOFT = (n) => CREAM.map((v) => v + 16 * n) // steel that gives way to the lens of whoever falls off the tether. 1: seen from beside or below it fades when it is close, 2: a cable, it fades just before the kart comes to it (the kart is almost as wide as the walkway, its wheels would go through), and earlier when he hangs beside the walkway, 3: a kerb, it fades only for him
const BAY = 11.5 // metres from rib to rib
export function outside(c, u) {
  const R = ways(c),
    hull = R.find((r) => r.id === 'hull'),
    tether = R.find((r) => r.id === 'tether'),
    net = R.find((r) => r.id === 'net')
  if (!hull) return null
  const o = {},
    [from, to] = away(hull),
    steel = new Net(),
    fine = new Net(),
    soft = new Net(),
    pt = (r, u_, q, y) => {
      const p = r.point(u_, q, o)
      return [p.x, p.y + UP + y, p.z]
    },
    list = []
  // The tether leaves on the outside of a bend. So that one sees it more than 2 s ahead its yellow kerb and a yellow rail begin 118 m before it, on the left of the deck
  const mouth = tether
      ? (() => {
          const p = tether.point(0, 0, {})
          hull.find(p.x, p.z)
          return hull.u
        })()
      : -1e3,
    LEAD = 118,
    OPEN = hull.doors.find((d) => d.q < 0 && d.u0 > mouth)?.u0 ?? mouth,
    leads = (r, U, e) => r === hull && e < 0 && U > mouth - LEAD && U < OPEN + 3
  // ---- What one drives on. at: metres right of the middle, metres along. info: half its width, what it is: 0 deck, 1 grating of the tether, 2 inside the second airlock
  const pos = [],
    nor = [],
    at = [],
    info = [],
    ix = []
  // A frame round the way: points (metres right, metres up) in the plane at U, w along the way, d deep, corners mitred
  const hoop = (r, U, P, w, d, col) => {
    const n = P.length,
      at_ = P.map((p, i) => {
        const a = P[max(0, i - 1)],
          b = P[min(n - 1, i + 1)]
        let l = hypot(p[0] - a[0], p[1] - a[1]) || 1,
          m = hypot(b[0] - p[0], b[1] - p[1]) || 1,
          e = [(p[0] - a[0]) / l, (p[1] - a[1]) / l],
          g = [(b[0] - p[0]) / m, (b[1] - p[1]) / m]
        if (!i) e = g
        if (i === n - 1) g = e
        let x = -(e[1] + g[1]),
          y = e[0] + g[0]
        const k = hypot(x, y)
        x /= k
        y /= k
        const c = max(0.5, -x * e[1] + y * e[0])
        return [(x * d) / 2 / c, (y * d) / 2 / c]
      }),
      c = (i, o, s) => pt(r, U + (s * w) / 2, P[i][0] + at_[i][0] * o, P[i][1] + at_[i][1] * o)
    for (let i = 1; i < n; i++)
      for (const [o, s, O, S] of [
        [-1, -1, 1, -1],
        [1, -1, 1, 1],
        [1, 1, -1, 1],
        [-1, 1, -1, -1],
      ])
        steel.quad([c(i - 1, o, s), c(i, o, s), c(i, O, S), c(i - 1, O, S)], col)
  }
  const over = (x, z) => {
    hull.find(x, z)
    return hull.u > 0 && hull.u < hull.long ? abs(hull.q) - hull.half(hull.u) : 60
  } // metres beyond the edge of the deck
  // Does something at metre u, q metres to the side of r, stand in the way of another strip?
  const inWay = (r, u_, q, m = 1) => {
    const p = r.point(u_, q, {})
    return [hull, tether, net].some((w) => {
      if (!w || w === r) return false
      w.find(p.x, p.z)
      return (
        w.u > -2 &&
        w.u < w.long + 2 &&
        abs(w.q) < max(w.half(max(0, min(w.long, w.u))), w.wide(max(0, min(w.long, w.u)), w.q || 1)) + m &&
        abs(w.top(max(0, min(w.long, w.u)), 0) - p.y) < (w === net ? 2.6 : 5)
      )
    })
  }
  const strip = (r, a, b, kind) => {
    const n = round((b - a) / 2),
      h = (b - a) / n
    let was = null
    const foot = (x, e) =>
      r.wide(x, e) + (r === hull && r.wall(max(0, x - 1), e) && r.wall(min(r.long, x + 1), e) ? LIP - 0.2 : 0) // up to the rail, where one stands
    for (let i = 0; i <= n; i++) {
      const u_ = a + i * h,
        L = foot(u_, -1),
        W = foot(u_, 1),
        row = [-L - 0.06, -L * 0.5, 0, W * 0.5, W + 0.06].map((q) => {
          const p = r.point(u_, q, o),
            k = r.top(min(r.long, u_ + 1), q) - r.top(max(0, u_ - 1), q),
            l = hypot(2, k)
          pos.push(p.x, p.y + UP, p.z)
          nor.push((-sin(p.a) * k) / l, 2 / l, (cos(p.a) * k) / l)
          at.push(q, u_)
          info.push(
            q < 0 ? L : W,
            typeof kind === 'function' ? kind(p) : kind,
            r === hull ? 1 : over(p.x, p.z)
          )
          return pos.length / 3 - 1
        })
      if (was) for (let k = 0; k < 4; k++) ix.push(was[k], was[k + 1], row[k], was[k + 1], row[k + 1], row[k])
      was = row
    }
  }
  const isLock = (p) => (p.x > COVER && p.x < LAND.mid[1] ? 2 : 0)
  strip(hull, from - 1, to + 1, isLock)
  if (tether) strip(tether, 0, tether.long, 1)
  // Where the tether lies on the deck itself the deck is the floor
  const g = new T.BufferGeometry(),
    set = (k, a, s) => g.setAttribute(k, new T.Float32BufferAttribute(a, s))
  set('position', pos, 3)
  set('normal', nor, 3)
  set('at', at, 2)
  set('info', info, 3)
  g.setIndex(ix)
  const deck = new T.Mesh(
    g,
    matter('deck', u, {
      attrs: 'attribute vec2 at;attribute vec3 info;',
      vary: 'varying vec2 vAt;varying vec3 vInfo;',
      vert: 'vAt=at;vInfo=info;if(info.y>.5&&info.y<1.5)p.y+=.03;',
      head: 'uniform sampler2D uGrain;',
      options: { side: T.DoubleSide },
      body: `
    float q=abs(vAt.x),s=vAt.y,W=vInfo.x,k=vInfo.y,w=max(fwidth(vAt.x),.006),v=max(fwidth(s),.006),n=clamp((vP.y+9.)*-.4,0.,1.);
    vec4 g1=texture2D(uGrain,vec2(vAt.x*.11,s*.017)),g2=texture2D(uGrain,vP.xz*.21),g3=texture2D(uGrain,vP.xz*.037);
    if(vInfo.z<-.10)discard;
    if(k>.5&&k<1.5&&V.y<0.&&smoothstep(5.,9.,far)<fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;      // whoever hangs beside the walkway sees past its underside
    if(k>.5&&k<1.5){                                            // grating: bars across, a rib on either side, nothing behind them but the dark
      float bar=smoothstep(.5+v*3.,.5-v*3.,abs(fract(s*3.)-.5)*2.),rib=smoothstep(w,-w,abs(abs(fract(vAt.x/1.25+.5)-.5)*1.25)-.07),solid=max(mix(bar,.5,clamp(v*5.,0.,1.)),rib);
      c=mix(vec3(.006,.007,.010),vec3(.235,.225,.20)*(.8+.4*g2.g),solid);float edge=smoothstep(-w,w,q-W+.42);c=mix(c,vec3(.60,.27,.035)*(.85+.3*g2.b),edge);
      float plate=smoothstep(v,-v,abs(fract(s/11.5)-.5)*11.5-.35);c=mix(c,vec3(.27,.26,.23),plate*(1.-edge));
      float bead=smoothstep(.16,.06,length(vec2(q-W+.21,(fract(s/3.83)-.5)*3.83)));glow+=vec3(1.,.62,.25)*bead*(1.1+1.5*smoothstep(.1,.7,Eve(vP.x)));wet=.35;
    }else{
      // Plates of 5.75 m, tread rolled into the two lanes, a cream walkway along the edge with a turquoise line, a lamp let into the floor at every joint
      float joint=abs(fract(s/5.75)-.5)*5.75,lane=smoothstep(w,-w,abs(q-W*.42)-W*.30),id=fract(sin(floor(s/5.75+.5)*12.9898+sign(vAt.x)*3.1)*4375.5);
      c=mix(vec3(.150,.158,.168),vec3(.212,.208,.194),id)*(.82+.38*g1.a);
      if(far<30.){vec2 e=vec2(vAt.x+s,vAt.x-s)*3.1,i=floor(e),t=fract(e)-.5,x=fwidth(e);float side=mod(i.x+i.y,2.),b=max(x.x,x.y);vec2 z=side>.5?t:t.yx;float d=max(abs(z.x)*3.6,abs(z.y)*1.2);c*=1.+lane*(smoothstep(.55+b,.45-b,d)-.30)*.42*smoothstep(.45,.12,b)*smoothstep(30.,12.,far);}
      float rub=smoothstep(.75,.0,abs(q-1.05-.25*sin(s*.06)))*.42*(.5+.6*g1.b);c*=1.-rub;
      c=mix(c,vec3(.34,.33,.30)*(.85+.3*g2.b),smoothstep(v,-v,abs(fract(s/11.5+.25)-.5)*11.5-.20)*.8);                                     // a bright sill across the way at every second joint
      c*=1.-.55*smoothstep(.05+v,.0,joint)*clamp(.10/v,0.,1.);
      float bolt=length(vec2(joint-.30,(fract(vAt.x*1.4)-.5)/1.4));c*=1.-.4*smoothstep(.075+v,.045,bolt)*step(v,.10);
      float walk=smoothstep(-w,w,q-W+1.05);c=mix(c,vec3(.285,.255,.20)*(.80+.34*g2.a)*(1.-.4*smoothstep(.05+v,0.,joint)),walk);
      float to_=step(vAt.x,0.)*smoothstep(${f(mouth - LEAD)}-v,${f(mouth - LEAD)}+v,s)*smoothstep(${f(OPEN + 1)}+v,${f(OPEN + 1)}-v,s);
      c=mix(c,mix(vec3(.050,.215,.205),vec3(.60,.27,.035),to_),smoothstep(w,-w,abs(q-W+1.12)-.13-.09*to_));c=mix(c,vec3(.60,.27,.035)*(.85+.3*g2.b),to_*smoothstep(-w,w,q-W+.62));
      glow+=to_*vec3(1.,.62,.25)*smoothstep(.16,.06,length(vec2(q-W+.31,(fract(s/3.83)-.5)*3.83)))*(1.1+1.5*smoothstep(.1,.7,Eve(vP.x)));
      {vec2 e=vec2(vAt.x,(fract(s/11.5+.25)-.5)*11.5);float d=length(e*vec2(1.,.6)),x=max(w,v*.6);c=mix(c,vec3(.42,.36,.26),smoothstep(x,-x,d-.24));glow+=vec3(1.,.70,.34)*smoothstep(x,-x,d-.15)*(1.1+1.4*smoothstep(.1,.7,Eve(vP.x)));}   // lamps in the floor, like on a taxiway
      if(s<${f(from + 8)}){float t=s-${f(from)};vec3 z=mix(vec3(.44,.385,.29),vec3(.52,.46,.35),g2.g)*(1.-.35*smoothstep(.05+v,0.,abs(fract(s/1.6)-.5)*1.6)*clamp(.1/v,0.,1.));                                  // the floor of the door: stone with two inlays of brass
        z=mix(z,vec3(.55,.31,.055),smoothstep(v,-v,abs(abs(t-3.6)-2.3)-.32));z=mix(z,vec3(.055,.215,.205),smoothstep(v,-v,abs(abs(t-3.6)-1.75)-.10));c=mix(c,z*(1.-.5*rub),smoothstep(v,-v,t-7.4));wet=.6;}
      float bead=smoothstep(.30,.10,length(vec2((q-W+.52)*1.,(fract(s/5.75)-.5)*5.75*.55)));glow+=vec3(1.,.66,.30)*bead*(.55+1.5*smoothstep(.1,.7,Eve(vP.x)));
      float eve_=smoothstep(.1,.7,Eve(vP.x)),pool_=exp(-dot(vec2((q-W+.5),(fract(s/5.75)-.5)*5.75),vec2((q-W+.5),(fract(s/5.75)-.5)*5.75))*.22);
      glow+=c*vec3(1.,.66,.32)*(exp(-abs(fract((s-${f((from + 9) % 23)})/23.+.5)-.5)*23.*.24)*(.55+2.2*eve_)*(.4+.6*q/W)+pool_*(.06+.95*eve_)+(k>1.5?.45+.8*eve_:0.));if(k>1.5){float h_=smoothstep(281.,302.,vP.x);glow+=c*mix(vec3(.95,1.,.86),vec3(.50,.32,.17),eve_)*h_*h_*1.3;}                       // light of the ribs, of the lamps along the edge, of the covered way
      wet=.55+.25*g3.a;
    }`,
    })
  )
  deck.name = 'deck'
  list.push(deck)
  // ---- Rails, girders under the deck, ribs
  // back: from here on the net lies beside the deck, at its height
  let back = 1e9
  if (net)
    for (let u = net.long - 60; u < net.long; u += 1) {
      const p = net.point(u, net.half(u), {})
      hull.find(p.x, p.z)
      if (abs(hull.q) < hull.half(hull.u) + 0.6 && abs(hull.top(hull.u, 0) - p.y) < 0.8) {
        back = hull.u
        break
      }
    }
  const rail = (r, a, b, low) => {
    const n = round((b - a) / 5.75),
      h = (b - a) / n
    for (const e of [-1, 1])
      for (let i = 0; i < n; i++) {
        const U = a + i * h,
          V = U + h,
          m = (U + V) / 2,
          lock = isLock(r.point(m, 0, o))
        if (
          !r.wall(m, e) ||
          !r.wall(U + 0.5, e) ||
          !r.wall(V - 0.5, e) ||
          lock ||
          (e < 0 && r === hull && net && U > back - 1)
        )
          continue
        const E = (x) => e * (r.wide(x, e) + LIP),
          TONE = leads(r, m, e) ? SUN : TEAL
        for (let k = 0; k < 2; k++) {
          const x = mix(U, V, k / 2),
            y = mix(U, V, (k + 1) / 2)
          steel.quad(
            [
              pt(r, x, E(x) - e * 0.3, -0.02),
              pt(r, y, E(y) - e * 0.3, -0.02),
              pt(r, y, E(y) - e * 0.16, 0.52),
              pt(r, x, E(x) - e * 0.16, 0.52),
            ],
            CREAM
          )
          steel.quad(
            [
              pt(r, x, E(x) - e * 0.16, 0.52),
              pt(r, y, E(y) - e * 0.16, 0.52),
              pt(r, y, E(y) + e * 0.16, 0.52),
              pt(r, x, E(x) + e * 0.16, 0.52),
            ],
            CREAM
          )
          steel.quad(
            [
              pt(r, x, E(x) + e * 0.16, 0.52),
              pt(r, y, E(y) + e * 0.16, 0.52),
              pt(r, y, E(y) + e * 0.16, -1.5),
              pt(r, x, E(x) + e * 0.16, -1.5),
            ],
            [0.36, 0.315, 0.24]
          )
          steel.quad(
            [
              pt(r, x, E(x) + e * 0.19, 0.18),
              pt(r, y, E(y) + e * 0.19, 0.18),
              pt(r, y, E(y) + e * 0.19, -0.12),
              pt(r, x, E(x) + e * 0.19, -0.12),
            ],
            TONE
          )
          fine.bar(
            pt(r, x, E(x), 1.16),
            pt(r, y, E(y), 1.16),
            TONE === SUN ? 0.24 : 0.17,
            TONE === SUN ? 0.24 : 0.17,
            TONE
          )
          fine.bar(pt(r, x, E(x), 0.84), pt(r, y, E(y), 0.84), 0.07, 0.07, CREAM)
        }
        const a_ = r.point(U, 0, o).a
        fine.bar(pt(r, U, E(U), 0.5), pt(r, U, E(U), 1.16), 0.13, 0.13, CREAM, [sin(a_), 0, -cos(a_)])
      }
  }
  rail(hull, from - 1, to + 1)
  {
    const n = round((to - from) / 5.75),
      h = (to - from) / n
    for (let i = 0; i < n; i++) {
      const U = from + i * h,
        V = U + h,
        W = hull.half(U),
        X = hull.half(V)
      const l = hull.wall(U + 0.5, -1) && hull.wall(V - 0.5, -1) ? LIP : 0.5,
        m = hull.wall(U + 0.5, 1) && hull.wall(V - 0.5, 1) ? LIP : 0.5
      steel.quad(
        [
          pt(hull, U, -W - l, -0.34),
          pt(hull, V, -X - l, -0.34),
          pt(hull, V, X + m, -0.34),
          pt(hull, U, W + m, -0.34),
        ],
        DARK
      )
      for (const e of [-0.55, 0.55])
        steel.bar(pt(hull, U, W * e, -0.66), pt(hull, V, X * e, -0.66), 0.5, 0.62, [0.2, 0.185, 0.15])
      steel.bar(pt(hull, U, -W - 0.4, -0.58), pt(hull, U, W + 0.4, -0.58), 0.4, 0.46, [0.2, 0.185, 0.15])
    }
  }
  // A rib every 23 m. Under the town a frame hangs from the hull round the deck; at the corner, where nothing is overhead, arms reach out from the end wall
  const arc = (r, U, half, y0, y1, n = 5) => {
    const l = []
    for (let i = 0; i <= n; i++) {
      const a = ((i / n) * PI) / 2
      l.push([half - (1 - sin(PI / 2 - a)) * 0 - half * 0.34 * (1 - cos(a)), mix(y1 - 2.6, y1, sin(a))])
    }
    return [[half, y0], ...l]
  }
  for (let U = from + 9; U < to - 6; U += BAY) {
    const p = hull.point(U, 0, o),
      x = p.x,
      z = p.z,
      y = p.y,
      a = p.a,
      W = hull.half(U) + LIP + 0.75
    if (isLock(p) || inWay(hull, U, -W) || inWay(hull, U, W)) continue
    const along = [sin(a), 0, -cos(a)]
    if (z > -END + 3) {
      const top = SKIN - y - UP - 0.1,
        side = arc(hull, U, W, -1.6, top)
      {
        const all = [
            ...side.filter((p) => U < back - 1 || p[1] > top - 0.8).map((p) => [-p[0], p[1]]),
            ...side.slice().reverse(),
          ],
          big = !(round((U - from - 9) / BAY) % 2)
        hoop(hull, U, all, big ? 1.1 : 0.46, big ? 0.62 : 0.4, big ? CREAM : TEAL)
        if (!big) continue
        hoop(hull, U, all, 0.36, 0.86, TEAL)
      }
      for (const e of U < back - 1 ? [-1, 1] : [1]) {
        steel.bar(
          pt(hull, U - 0.0, e * (W - 0.36), 0.9),
          pt(hull, U, e * (W - 0.36), top - 3.0),
          0.34,
          0.1,
          LAMP,
          along
        )
        steel.bar(pt(hull, U, e * W, 0.1), pt(hull, U, e * W, 0.75), 1.16, 0.7, SUN, along)
      }
      steel.bar(pt(hull, U, -W * 0.5, top - 0.36), pt(hull, U, W * 0.5, top - 0.36), 0.34, 0.1, LAMP, along)
      steel.bar(pt(hull, U, -W, -0.7), pt(hull, U, W, -0.7), 0.9, 0.5, CREAM, along)
    }
  }
  // Round the corner nothing is overhead: tall crooks on the inner rail, a lamp at the end of each, and under the deck struts from the wall
  for (let U = from + 3; U < to; U += 11.5) {
    const p = hull.point(U, 0, o),
      z = p.z,
      x = p.x,
      al = [sin(p.a), 0, -cos(p.a)]
    if (z > -END - 7 || x > 104) continue
    const W = hull.half(U) + LIP,
      l = []
    for (let i = 0; i <= 7; i++) {
      const a = (i / 7) * PI * 0.62
      l.push([W + 0.3 - 3.4 * (1 - cos(a)), 4.2 + 3.4 * sin(a)])
    }
    steel.bar(pt(hull, U, W + 0.3, -1.2), pt(hull, U, W + 0.3, 4.2), 0.34, 0.34, CREAM, al)
    hoop(hull, U, [[W + 0.3, 4.1], ...l.slice(0, 3)], 0.32, 0.32, TEAL)
    hoop(hull, U, l.slice(2), 0.26, 0.26, CREAM)
    const e = l.at(-1)
    steel.bar(
      pt(hull, U - 0.9, e[0] - 0.2, e[1] - 0.16),
      pt(hull, U + 0.9, e[0] - 0.2, e[1] - 0.16),
      0.62,
      0.18,
      LAMP
    )
    steel.bar(pt(hull, U - 1.1, e[0] - 0.2, e[1]), pt(hull, U + 1.1, e[0] - 0.2, e[1]), 0.86, 0.16, CREAM)
    if ((((U - from) / 11.5) | 0) % 2 === 0)
      steel.bar([x * 0.86, p.y - 9, -END - 1], pt(hull, U, -W, -1.2), 0.7, 0.7, CREAM)
  }
  // Close to the wheels, so that one feels how fast it goes: slim posts with a strip of light in the rail, between the ribs and all round the outside of the corner
  for (let U = from + 6; U < to; U += 5.75) {
    const p = hull.point(U, 0, o)
    if (isLock(p)) continue
    const al = [sin(p.a), 0, -cos(p.a)],
      free = p.z < -END + 3
    for (const e of [-1, 1]) {
      const E = e * (hull.wide(U, e) + LIP + 0.12)
      if (!hull.wall(U, e) || (free && e > 0) || (e < 0 && U > back - 1) || inWay(hull, U, E)) continue
      const t = free ? 2.1 : 2.7
      fine.bar(pt(hull, U, E, 0.3), pt(hull, U, E * 1.02, t), 0.3, 0.17, CREAM, al)
      fine.bar(
        pt(hull, U, E - e * 0.12, 1.35),
        pt(hull, U, E * 1.018 - e * 0.12, t - 0.15),
        0.12,
        0.06,
        LAMP,
        al
      )
    }
  }
  // ---- The second airlock: a covered way from under the hull up to the lawn. Its mouth is a frame with light in it; its inner walls are painted in juniper-lock.js
  const [u0, u1] = locks(hull)[1],
    pipe = (U0, U1, at, rad, col, n = 8) => {
      const m = max(1, round((U1 - U0) / 3)),
        p = (U, k) => {
          const [q, y] = at(U),
            a = (k / n) * 2 * PI
          return pt(hull, U, q + cos(a) * rad, y + sin(a) * rad)
        }
      for (let i = 0; i < m; i++) {
        const a = U0 + ((U1 - U0) * i) / m,
          b = U0 + ((U1 - U0) * (i + 1)) / m
        for (let k = 0; k < n; k++) steel.quad([p(a, k), p(b, k), p(b, k + 1), p(a, k + 1)], col)
      }
    }
  let inner = null
  {
    const n = round((u1 - u0) / 3),
      h = (u1 - u0) / n,
      H = LOCK.high,
      W = (x) => hull.half(x) + LIP
    // from outside: a casing of concrete in the shape of its mouth, cast in rings
    const shell = (x, g = 0) => {
        const w = W(x)
        return [
          [w + 0.75 + g, -1.6],
          [w + 0.75 + g, H - 2.4],
          [w * 0.72 - 0.1 + g * 0.5, H + 0.52 + g],
          [0.1 - w * 0.72 - g * 0.5, H + 0.52 + g],
          [-w - 0.75 - g, H - 2.4],
          [-w - 0.75 - g, -1.6],
        ]
      },
      TINT = [
        [0.33, 0.3, 0.235],
        [0.4, 0.365, 0.285],
        [0.44, 0.4, 0.315],
        [0.4, 0.365, 0.285],
        [0.33, 0.3, 0.235],
      ]
    for (let i = 0; i < n; i++) {
      const U = u0 + i * h,
        V = U + h
      for (const e of [-1, 1]) {
        steel.bar(pt(hull, U, e * (W(U) + 0.2), 1.5), pt(hull, V, e * (W(V) + 0.2), 1.5), 0.12, 0.22, LAMP)
      }
      {
        const A = shell(U),
          B = shell(V)
        for (let k = 0; k < 5; k++)
          steel.quad(
            [pt(hull, U, ...A[k]), pt(hull, V, ...B[k]), pt(hull, V, ...B[k + 1]), pt(hull, U, ...A[k + 1])],
            TINT[k]
          )
        if (i % 2 === 1) hoop(hull, U, shell(U, 0.05), 0.42, 0.16, [0.37, 0.335, 0.26])
      }
      if (i % 2 === 0)
        hoop(
          hull,
          U,
          [
            [-W(U) - 0.2, 0],
            [-W(U) - 0.4, H - 2],
            [-W(U) * 0.6, H - 0.1],
            [W(U) * 0.6, H - 0.1],
            [W(U) + 0.4, H - 2],
            [W(U) + 0.2, 0],
          ],
          0.55,
          0.5,
          CREAM
        )
    }
    inner = lock(hull, u0, u1, W, pt, h * 2, u)
    // pipes under the slope of the roof, a collar on each at every frame, and one that comes down beside every second frame
    const RUN = [
      [0.8, 0.19, TEAL],
      [0.5, 0.13, SUN],
      [0.24, 0.16, CREAM],
    ]
    for (const e of [-1, 1])
      for (const [k, rad, col] of RUN) {
        const at = (U) => [e * mix(W(U) * LOCK.roof, W(U) + 0.5, k), mix(H, LOCK.wall, k) - rad - 0.16]
        pipe(u0 + 1.2, u1 - 1.2, at, rad, col)
        for (let i = 2; i < n; i += 2)
          for (const g of [-0.75, 0.75])
            pipe(u0 + i * h + g - 0.09, u0 + i * h + g + 0.09, at, rad + 0.07, GREY)
      }
    for (let i = 2; i < n; i += 4)
      for (const e of [-1, 1]) {
        const U = u0 + i * h + 0.62 * e,
          w = W(U)
        steel.bar(
          pt(hull, U, e * (w + 0.22), 1.7),
          pt(hull, U, e * (w + 0.38), LOCK.wall - 0.1),
          0.2,
          0.2,
          TEAL
        )
        steel.bar(pt(hull, U, e * (w + 0.2), 2.5), pt(hull, U, e * (w + 0.22), 2.75), 0.34, 0.34, SUN)
      }
    // the turning lamps: a foot, a glass that shines
    for (const { x, y, z } of inner.lamps) {
      steel.bar([x, y + 0.55, z], [x, y + 0.28, z], 0.62, 0.62, GREY, [1, 0, 0])
      steel.bar([x, y + 0.28, z], [x, y - 0.12, z], 0.4, 0.4, [2.9, 0.8, 0.05], [1, 0, 0])
    }
    // the leaves of its two doors, drawn back into the walls: a cream slab with a yellow edge and three bolts
    for (const U of [u0 + 1.5, u1 - 1.5])
      for (const e of [-1, 1]) {
        const w = W(U),
          a = hull.point(U, 0, o).a,
          up = [sin(a), 0, -cos(a)]
        steel.bar(
          pt(hull, U, e * (w + 0.12), -0.3),
          pt(hull, U, e * (w + 0.3), LOCK.wall + 0.3),
          0.62,
          0.72,
          CREAM,
          up
        )
        steel.bar(
          pt(hull, U, e * (w - 0.2), -0.3),
          pt(hull, U, e * (w - 0.02), LOCK.wall + 0.2),
          0.1,
          0.5,
          SUN,
          up
        )
        for (const y of [1.1, 2.5, 3.9])
          steel.bar(pt(hull, U, e * (w - 0.4), y), pt(hull, U, e * (w - 0.1), y), 0.24, 0.24, GREY)
      }
    // both mouths: a collar, a band of light, lamps like the great door
    for (const [U, g] of [
      [u0, -1],
      [u1, 1],
    ]) {
      const p = hull.point(U, 0, o),
        al = [sin(p.a), 0, -cos(p.a)],
        w = W(U),
        loop = [
          [w + 0.9, -1.2],
          [w + 0.9, H - 2.3],
          [w * 0.72, H + 0.7],
          [-w * 0.72, H + 0.7],
          [-w - 0.9, H - 2.3],
          [-w - 0.9, -1.2],
        ],
        d = g * 0.9
      hoop(hull, U + d, loop, 2.6, 1.7, CREAM)
      for (let i = 1; i < loop.length; i++) {
        const A = loop[i - 1],
          B = loop[i],
          s = 0.9
        steel.bar(
          pt(hull, U + d * 2.3, A[0] * s, A[1] * 0.94),
          pt(hull, U + d * 2.3, B[0] * s, B[1] * 0.94),
          0.12,
          0.42,
          LAMP,
          al
        )
        steel.bar(
          pt(hull, U + d * 2.35, A[0] * 1.06, A[1] + 0.25),
          pt(hull, U + d * 2.35, B[0] * 1.06, B[1] + 0.25),
          0.14,
          0.34,
          TEAL,
          al
        )
      }
    }
  }
  // ---- The tether: cables from the hull, one every other bay on either side, straight to its edge, so that nothing stands beside it where one falls, and what holds the net
  if (tether) {
    for (let U = 28; U < tether.long - 24; U += 11.5) {
      const p = tether.point(U, 0, o),
        z = p.z,
        W = tether.half(U) + 0.25,
        a = p.a
      if (over(p.x, p.z) < 4.2) continue
      soft.bar(pt(tether, U, -W, -0.22), pt(tether, U, W, -0.22), 0.28, 0.34, SOFT(1), [sin(a), 0, -cos(a)])
      if (z > -END + 2)
        for (const e of [-1, 1])
          if (tether.wide(U, e) < tether.half(U) + 0.5)
            soft.bar(
              pt(tether, U, e * (W - 0.12), -0.1),
              pt(tether, U, e * (W + 3.4), SKIN - p.y - UP),
              0.085,
              0.085,
              SOFT(2),
              [sin(a), 0, -cos(a)]
            )
    }
    for (const e of [-1, 1])
      for (let U = 4; U < tether.long - 6; U += 5.75) {
        const V = min(U + 5.75, tether.long - 4),
          A = tether.point(U, e * tether.half(U), o),
          B = over(A.x, A.z),
          C = tether.point(V, e * tether.half(V), o)
        if (min(B, over(C.x, C.z)) < 0.8) continue
        soft.bar(
          pt(tether, U, e * (tether.half(U) + 0.1), -0.16),
          pt(tether, V, e * (tether.half(V) + 0.1), -0.16),
          0.24,
          0.42,
          SOFT(1)
        )
      }
  }
  // Where the walkway's edge holds a kart a low cream kerb stands on it, as on the deck of the hull. On the right it ends at the railing of the hull. Where the edge is flat and yellow it is open
  if (tether)
    for (const e of [-1, 1])
      for (let a = 100; a < tether.long; a++) {
        const on = (x) => {
          if (x >= tether.long || !tether.wall(x, e)) return false
          const p = tether.point(x, e * (tether.wide(x, e) + 0.4), {})
          return e < 0 || over(p.x, p.z) > 2.3
        }
        if (!on(a)) continue
        let b = a
        while (on(b + 1)) b++
        const n = max(1, round((b - a) / 2)),
          h = (b - a) / n,
          E = (x, d) => e * (tether.wide(x, e) + d),
          H = (x) => 0.06 + 0.46 * min(1, (x - a) / 5, e < 0 ? (b - x) / 4 : 1)
        for (let i = 0; i < n && b > a; i++) {
          const U = a + i * h,
            V = U + h,
            col = SOFT(3),
            q = (d, D, y, Y) =>
              soft.quad(
                [
                  pt(tether, U, E(U, d), y(U)),
                  pt(tether, V, E(V, d), y(V)),
                  pt(tether, V, E(V, D), Y(V)),
                  pt(tether, U, E(U, D), Y(U)),
                ],
                col
              )
          q(0.02, 0.1, () => -0.02, H)
          q(0.1, 0.32, H, H)
          q(0.32, 0.36, H, () => -0.34)
        }
        a = b
      }
  if (net) {
    for (let U = 8; U < net.long * 0.86; U += 23)
      for (const e of [-1, 1]) {
        const p = net.point(U, e * (net.half(U) + 2.5), o)
        if (p.z > -END + 2 && over(p.x, p.z) > 2.5)
          steel.bar(
            pt(net, U, e * (net.half(U) + 0.4), 0.5),
            pt(net, U, e * (net.half(U) + 5), SKIN - p.y - UP),
            0.14,
            0.14,
            CREAM
          )
      }
    for (const e of [-1, 1])
      for (let U = 2; U < net.long - 14; U += 2.875) {
        const V = U + 2.875
        {
          const p = net.point(V, e * net.half(V), o)
          if (p.y > -20.6 && (e > 0 ? over(p.x, p.z) < 1.5 : over(p.x, p.z) < 0.5 || p.x > COVER - 1.6))
            continue
        }
        steel.bar(
          pt(net, U, e * (net.half(U) + 0.2), 0.4),
          pt(net, V, e * (net.half(V) + 0.2), 0.4),
          0.26,
          0.26,
          SUN
        )
      }
    // its last rope is tied to the deck
    for (let U = net.long - 60; U < net.long; U += 0.5) {
      const q = -net.half(U) - 0.2,
        p = net.point(U, q, {})
      if (p.x < COVER - 1.8 && over(p.x, p.z) > 0.5) continue
      hull.find(p.x, p.z)
      const u = hull.u
      if (hull.q < -hull.wide(u, -1) - LIP)
        steel.bar(pt(net, U, q, 0.4), pt(hull, u + 1.5, -hull.wide(u, -1) - LIP + 0.1, -0.1), 0.26, 0.26, SUN)
      break
    }
  }
  // ---- The skin of the hull over two valleys, and the outer face of the end wall
  const skin = [],
    sn = [],
    si = [],
    face = (P, n) => {
      const b = skin.length / 3
      for (const q of P) {
        skin.push(...q)
        sn.push(...n)
      }
      si.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
  for (const mid of LAND.mid.slice(0, 2)) {
    const X = LAND.half + 1.5,
      N = 16,
      M = 20
    for (let i = 0; i < N; i++)
      for (let k = 0; k < M; k++) {
        const x0 = mid - X + (2 * X * i) / N,
          x1 = mid - X + (2 * X * (i + 1)) / N,
          z0 = -END - 1 + ((2 * END + 2) * k) / M,
          z1 = -END - 1 + ((2 * END + 2) * (k + 1)) / M
        face(
          [
            [x0, SKIN, z0],
            [x1, SKIN, z0],
            [x1, SKIN, z1],
            [x0, SKIN, z1],
          ],
          [0, -1, 0]
        )
      }
    for (const e of [-1, 1])
      for (let k = 0; k < M; k++) {
        const x = mid + e * X,
          z0 = -END + (2 * END * k) / M,
          z1 = -END + (2 * END * (k + 1)) / M
        face(
          [
            [x, SKIN, z0],
            [x, SKIN, z1],
            [x, SKIN + 2.4, z1],
            [x, SKIN + 2.4, z0],
          ],
          [e, 0, 0]
        )
      }
  }
  {
    const N = 120,
      Z = -END - 1
    for (let i = 0; i < N; i++) {
      const x0 = (i / N - 0.5) * TURN,
        x1 = ((i + 1) / N - 0.5) * TURN
      for (const [y0, y1, z0, z1, n] of [
        [SKIN, 20, Z, Z, [0, 0, -1]],
        [20, 20, Z, Z - 9.5, [0, -1, 0]],
        [20, 52, Z - 9.5, Z - 9.5, [0, 0, -1]],
      ])
        for (let k = 0; k < (y1 - y0 > 25 ? 2 : 1); k++) {
          const m = y1 - y0 > 25 ? 2 : 1,
            a = mix(y0, y1, k / m),
            b = mix(y0, y1, (k + 1) / m)
          face(
            z0 === z1
              ? [
                  [x0, a, z0],
                  [x1, a, z0],
                  [x1, b, z0],
                  [x0, b, z0],
                ]
              : [
                  [x0, a, z0],
                  [x1, a, z0],
                  [x1, a, z1],
                  [x0, a, z1],
                ],
            n
          )
        }
    }
  }
  const h = new T.BufferGeometry()
  h.setAttribute('position', new T.Float32BufferAttribute(skin, 3))
  h.setAttribute('normal', new T.Float32BufferAttribute(sn, 3))
  h.setIndex(si)
  const A = hull.point(u0 - 6, 0, {}),
    B = hull.point(u1, 0, {}),
    slot = [A.x, A.z, B.x, B.z]
  const plates = new T.Mesh(
    h,
    matter(
      'hull',
      { ...u, uSlot: { value: new T.Vector4(...slot) } },
      {
        head: 'uniform sampler2D uGrain;uniform vec4 uSlot;float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}',
        options: { side: T.DoubleSide },
        body: `
    bool wall=abs(N.z)>.5,shelf=!wall&&vP.z<${f(-END - 1.2)};vec2 P=wall?vP.xy:vP.xz;
    if(wall&&length(vec2(mod(vP.x+${f(TURN / 2)},${f(TURN)})-${f(TURN / 2)},vP.y-${f(DOOR.y)}))<${f(DOOR.r - 0.4)})discard;
    if(shelf&&abs(mod(vP.x+${f(TURN / 2)},${f(TURN)})-${f(TURN / 2)})<${f(DOOR.r + 1)})discard;                // no ledge across the open door
    if(!wall){vec2 a=uSlot.xy,d=uSlot.zw-a;float l=length(d);d/=l;vec2 e=vP.xz-a;float t=dot(e,d),q=abs(e.x*d.y-e.y*d.x);if(t>-1.&&t<l+4.&&q<7.4)discard;}
    // Plates in courses, each a shade of its own, seams with rivets; every fourth seam a flat rib; a line of small round windows; stains where water ran before it froze
    vec2 S=wall?vec2(${f(TURN / 144)},5.38):vec2(5.12,11.6);float row=floor(P.y/S.y);vec2 q=vec2(P.x/S.x+.5*mod(row,2.),P.y/S.y),i=floor(q),e=(fract(q)-.5)*S,b=S*.5-abs(e);float id=hash(i),w=length(fwidth(P))*.7+.004,m=min(b.x,b.y);
    vec4 g=texture2D(uGrain,P*.043),g2=texture2D(uGrain,P*vec2(.19,.06));
    c=mix(vec3(.225,.212,.185),vec3(.275,.252,.208),id)*(.80+.30*g.a+.12*g2.b);if(id>.975)c=mix(c,vec3(.44,.20,.04),.75);if(!wall){float l_=abs(vP.x-${f(TURN / 3)}*floor(vP.x/${f(TURN / 3)}+.5));c=mix(c,vec3(.065,.21,.20)*(.85+.25*g.b),smoothstep(w,-w,abs(l_-112.)-2.6));c=mix(c,vec3(.44,.385,.28),smoothstep(w,-w,abs(l_-107.6)-.5));}
    c*=1.-.60*smoothstep(.05+w,.0,m)*clamp(.09/w,0.,1.);float bolt=length(vec2(m-.26,(fract((b.x<b.y?e.y:e.x)*1.15)-.5)/1.15));c*=1.+.35*smoothstep(.085+w,.045,bolt)*step(w,.12);
    float rib=wall?1e3:abs(fract(vP.z/46.+.5)-.5)*46.;c=mix(c,vec3(.40,.345,.25)*(.85+.25*g.b),smoothstep(w,-w,rib-.8));c*=1.-.5*smoothstep(1.3+w,.8,rib)*step(.8,rib);
    vec2 port=vec2(e.x,e.y-(wall?0.:2.));if(fract(id*7.7)>.60&&!shelf){float d=length(port);c=mix(c,vec3(.40,.35,.26),smoothstep(w,-w,d-.78));float on=smoothstep(w,-w,d-.56);c=mix(c,vec3(.02,.025,.03),on);glow+=vec3(1.,.66,.32)*on*(fract(id*31.)>.35?1.:.05)*(.8+1.5*smoothstep(.1,.7,Eve(vP.x)));}
    if(wall){float r_=length(vec2(mod(vP.x+${f(TURN / 2)},${f(TURN)})-${f(TURN / 2)},vP.y-${f(DOOR.y)}))-${f(DOOR.r)};c=mix(c,vec3(.60,.30,.04)*(.85+.3*g.b),smoothstep(w,-w,abs(r_-1.6)-.7));glow+=vec3(1.,.52,.18)*exp(-max(r_,0.)*.22)*.22;}
    c*=.86;wet=.18;`,
      }
    )
  )
  plates.name = 'hullskin'
  list.push(plates)
  // ---- The net: rope as thin as rope, so it has to fade and not flicker
  if (net) {
    const p = [],
      n = [],
      t = [],
      o_ = [],
      i_ = [],
      M = round(net.long / 2.5),
      K = 8
    for (let i = 0; i <= M; i++)
      for (let k = 0; k <= K; k++) {
        const U = (net.long * i) / M,
          W = net.half(U),
          q = ((k / K) * 2 - 1) * W,
          v = net.point(U, q, o),
          sag = 0.0
        p.push(v.x, v.y + UP - 0.25 + 0.9 * (q / W) ** 4 - sag, v.z)
        n.push(0, 1, 0)
        t.push(q, U)
        const beside = over(v.x, v.z),
          below = hull.u > 0 && hull.u < hull.long && hull.top(hull.u, 0) - v.y > 1.3
        o_.push(min(below ? max(beside, 3) : beside - 0.45, (COVER - 1.5 - v.x) * (beside < 3 ? 1 : 9)))
        if (i < M && k < K) {
          const a = i * (K + 1) + k
          i_.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1)
        }
      }
    const g3 = new T.BufferGeometry()
    g3.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g3.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    g3.setAttribute('at', new T.Float32BufferAttribute(t, 2))
    g3.setAttribute('over', new T.Float32BufferAttribute(o_, 1))
    g3.setIndex(i_)
    const m = new T.Mesh(
      g3,
      matter('net', u, {
        attrs: 'attribute vec2 at;attribute float over;',
        vary: 'varying vec2 vAt;varying float vOver;',
        vert: 'vAt=at;vOver=over;',
        options: { side: T.DoubleSide, transparent: true, depthWrite: false },
        body: `
      if(vOver<0.)discard;vec2 e=vec2(vAt.x+vAt.y,vAt.x-vAt.y)*.30,x=max(fwidth(e),.0005),d=abs(fract(e)-.5),r=smoothstep(vec2(.5)-.016-x,vec2(.5)-.016+x*.2,d)*clamp(.032/x,0.,1.);float rope=max(max(r.x,r.y),smoothstep(.055,.035,length(.5-d))*step(max(x.x,x.y),.03));
      c=vec3(.62,.25,.03);glow+=c*(.25+.5*smoothstep(.1,.7,Eve(vP.x)));`,
        out: 'gl_FragColor=vec4(townTone(o),clamp(rope+.012,0.,1.)*smoothstep(170.,60.,far));',
      })
    )
    m.name = 'net'
    m.renderOrder = 7
    list.push(m)
    const more = backstop(c, m.material)
    if (more) list.push(more)
  }
  const fell = { value: 0 },
    paint = shining(u),
    frame = steel.mesh(paint),
    small = fine.mesh(paint),
    give = soft.mesh(shining({ ...u, uFell: fell }, true))
  frame.name = 'outsteel'
  small.name = 'outsmall'
  give.name = 'outsoft'
  const film = curtains(hull, u0, (x) => hull.half(x) + LIP, LOCK, u)
  list.push(frame, small, give, inner.skin, inner.air, ...film.list)
  // Cut into pieces along the way, in one order: of each mesh only the stretch in view is drawn, in one go. The small things only within reach
  const PIECE = 26,
    K = ceil(hull.long / PIECE),
    W3 = [0, 0, 0],
    parts = [deck, frame, small, give, net && list.find((m) => m.name === 'net'), inner.skin, inner.air]
      .filter(Boolean)
      .map((mesh) => {
        const g = mesh.geometry,
          P = g.attributes.position.array,
          I = g.index.array,
          n = I.length / 3,
          key = new Uint8Array(n),
          many = new Uint32Array(K + 1),
          box = Array.from({ length: K }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])
        for (let t = 0; t < n; t++) {
          let x = 0,
            z = 0
          for (let j = 0; j < 3; j++) {
            x += P[I[t * 3 + j] * 3] / 3
            z += P[I[t * 3 + j] * 3 + 2] / 3
          }
          hull.find(x, z)
          const k = (key[t] = max(0, min(K - 1, (hull.u / PIECE) | 0))),
            b = box[k]
          many[k + 1]++
          for (let j = 0; j < 3; j++)
            for (let q = 0; q < 3; q++) {
              const v = P[I[t * 3 + j] * 3 + q]
              b[q] = min(b[q], v)
              b[q + 3] = max(b[q + 3], v)
            }
        }
        for (let k = 0; k < K; k++) many[k + 1] += many[k]
        const at_ = many.slice(),
          J = new I.constructor(I.length)
        for (let t = 0; t < n; t++) {
          const k = at_[key[t]]++
          for (let j = 0; j < 3; j++) J[k * 3 + j] = I[t * 3 + j]
        }
        g.setIndex(new T.BufferAttribute(J, 1))
        return {
          mesh,
          many,
          near:
            mesh === small
              ? 120
              : mesh === give
                ? 240
                : mesh === inner.air
                  ? 90
                  : mesh === inner.skin
                    ? 320
                    : 1e9,
          ball: box.map((b) => [
            (b[0] + b[3]) / 2,
            (b[1] + b[4]) / 2,
            (b[2] + b[5]) / 2,
            hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2,
          ]),
        }
      })
  // e: the camera's inverse matrix, tx, ty: tangents of half the view
  return {
    list,
    step: film.step,
    look(cam) {
      const p = cam.position,
        x = p.x - TURN * round((p.x - 150) / TURN)
      return max(min(1, max(0, (-6 - p.y) / 5)), min(1, max(0, (-END + 3 - p.z) / 9)))
    },
    see(cam, out, e, tx, ty) {
      const p = cam.position,
        X = p.x - TURN * round((p.x - 150) / TURN),
        door = abs(X) < 70
      if (tether) {
        const { u: u_, q: q_ } = tether
        tether.find(X, p.z)
        const v = tether.u
        fell.value =
          v > 0 && v < tether.long && abs(p.y - tether.top(v, 0)) < 9
            ? max(0, min(1, (abs(tether.q) - tether.half(v) + 1.5) / 1.2))
            : 0
        tether.u = u_
        tether.q = q_
      }
      plates.visible = out > 0 || (X > 60 && X < 330) || (p.z < -60 && X > -180)
      for (const { mesh, many, near, ball } of parts) {
        let a = K,
          b = -1
        for (let k = 0; k < K; k++) {
          const [bx, by, bz, r] = ball[k]
          if (many[k + 1] === many[k] || (out <= 0 && bz + r < -END && !door)) continue // from inside the corner of the way shows only through the great door
          roll(bx, by, bz, X, W3)
          const x = W3[0] + p.x - X,
            y = W3[1],
            z = W3[2],
            d = -(e[2] * x + e[6] * y + e[10] * z + e[14])
          if (
            d < -r ||
            abs(e[0] * x + e[4] * y + e[8] * z + e[12]) > d * tx + r * 1.5 ||
            abs(e[1] * x + e[5] * y + e[9] * z + e[13]) > d * ty + r * 1.5 ||
            hypot(x - p.x, y - p.y, z - p.z) - r > near
          )
            continue
          if (k < a) a = k
          b = k
        }
        mesh.visible = b >= 0
        if (b >= 0) mesh.geometry.setDrawRange(many[a] * 3, (many[b + 1] - many[a]) * 3)
      }
    },
  }
}
// The steel of the town, with lamps: a colour above 1 shines by itself
// give: the part beside the tether that fades close to the lens (SOFT). A material of its own, so that all the rest is drawn without a discard
function shining(u, give = false) {
  return matter(give ? 'outsoft' : 'outsteel', u, {
    attrs: 'attribute vec3 color;',
    vary: 'varying vec3 vC;',
    vert: 'vC=color;',
    head: 'uniform sampler2D uGrain;' + (give ? 'uniform float uFell;' : ''),
    options: { side: T.DoubleSide },
    body: `
${
  give
    ? `    float soft=floor(vC.r/16.+.02);vec3 tint=vC-16.*soft;
    if(soft>.5&&(soft>2.5?mix(1.,smoothstep(7.,11.,far),step(.5,uFell)):soft>1.5?mix(smoothstep(10.5,13.,far),smoothstep(14.,15.5,far),step(.5,uFell)):N.y>.5?1.:smoothstep(7.,11.,far))<fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;`
    : 'vec3 tint=vC;'
}
    float g=texture2D(uGrain,vP.xz*.09+vP.y*.13).a,h=texture2D(uGrain,vP.xy*.31+vP.z*.2).b;c=min(tint,vec3(.7))*(.86+.16*g+.08*h);wet=.3;
    float in_=smoothstep(255.,258.,vP.x)*smoothstep(308.,305.,vP.x)*smoothstep(-93.,-94.,vP.z);float h_=smoothstep(281.,302.,vP.x),e_=smoothstep(.1,.7,Eve(vP.x));glow+=c*in_*(vec3(1.,.70,.38)*(.38+.55*e_)+mix(vec3(.62,.66,.58),vec3(.40,.27,.15),e_)*h_*h_*1.2);   // the lamps of the covered way on its walls
    if(tint.r>1.){glow+=tint*vec3(.44,.42,.36)*(.75+.7*smoothstep(.1,.7,Eve(vP.x)));c=tint.g<tint.r*.4?vec3(.5,.14,.01):vec3(.6,.5,.35);}`,
  })
}
