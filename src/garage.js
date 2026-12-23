// The garage: choose one of six karts on a turntable at the start line of the course you picked.
//   new Garage({view,screen,sound,touch,save,prefs})
//     .open({head,go,back,start})       parks the kart on a turntable at the start line of the course already on show
//     .press(code), .command(name)      return true when the garage used them
//     .close()                          takes everything out of the scene again
import * as T from 'three'
import { makeKart, models } from './kart.js'
import { KARTS, player, choose } from './karts.js'
import { Batch, PI, TAU, clamp } from './mesh.js'
import { icon, key, el } from './ui.js'
import { liveries, helmets, worn, mix, wear } from './liveries.js'
import { teams } from './kart.js'
export { KARTS, player, choose, kartOf } from './karts.js'

const STATS = [
  ['top', 'Top speed'],
  ['accel', 'Acceleration'],
  ['grip', 'Grip'],
  ['turn', 'Handling'],
  ['drift', 'Drift charge'],
  ['shove', 'Weight'],
]
// A marker between two ends: more is not better here
const TRAITS = [
  ['slip', 'Slide', 'Tight', 'Wide'],
  ['boost', 'Boost', 'Short, hard', 'Long, soft'],
]
const mark = (k, x) => {
  const a = KARTS.map((q) => Math.log(q.tune[k])),
    lo = Math.min(...a),
    hi = Math.max(...a)
  return Math.round(1 + ((SEG - 3) * (Math.log(x) - lo)) / (hi - lo))
}
const SEG = 14
// Each bar runs from the weakest kart of the six to the strongest. Top speeds lie closer together than the rest, because each percent is worth far more
const span = Object.fromEntries(
  STATS.map(([k]) => [
    k,
    [Math.min(...KARTS.map((q) => q.tune[k])), Math.max(...KARTS.map((q) => q.tune[k]))],
  ])
)
const bars = (k, x) => Math.round(5 + ((SEG - 5) * (x - span[k][0])) / (span[k][1] - span[k][0]))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const out = (x) => 1 - (1 - clamp(x)) ** 3
const LOCK =
    '<svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.5v11h-13V10zm2.4 0h5.2V7a2.6 2.6 0 0 0-5.2 0z"/></svg>',
  hex = (n) => '#' + n.toString(16).padStart(6, '0')
const HERO = 0.62 // nose towards the camera, showing a flank

// A steel turntable, let into a ring of hazard stripes
function turntable(parent) {
  const b = new Batch(),
    R = 3.35
  b.tube(0x33373d, [0, -0.09, 0], R + 0.42, R + 0.6, 0.2, undefined, 56)
  for (let i = 0; i < 56; i++) {
    const a = ((i + 0.5) / 56) * TAU,
      u = PI / 56,
      P = (r, q) => [r * Math.sin(a + q), 0.013, r * Math.cos(a + q)]
    b.face(i % 2 ? 0xe8a51c : 0x17181b, P(R + 0.08, -u), P(R + 0.38, -u), P(R + 0.38, u), P(R + 0.08, u))
  }
  const rim = b.finish(parent),
    d = new Batch()
  d.tube(0x4a5058, [0, -0.03, 0], R, R, 0.13, undefined, 56, 0.1)
  for (let i = 0; i < 12; i++)
    d.at([0, 0.037, 0], [0, (i / 12) * TAU, 0], () => {
      // tread plates between radial seams
      const s = 0.012
      d.face(0x1b1d21, [-s, 0, 0.5], [s, 0, 0.5], [s, 0, R - 0.05], [-s, 0, R - 0.05])
      for (let r = 0; r < 4; r++)
        for (let k = -r - 1; k <= r + 1; k++)
          d.face(
            0x646b74,
            ...[
              [-0.13, -0.018],
              [0.13, -0.018],
              [0.13, 0.018],
              [-0.13, 0.018],
            ].map(([x, z]) => {
              const q = 0.262 + (k * 0.36) / (r + 1.6),
                g = k & 1 ? 0.7 : -0.7,
                c = Math.cos(g),
                n = Math.sin(g),
                h = 0.9 + r * 0.66
              return [h * Math.sin(q) + x * c - z * n, 0.002, h * Math.cos(q) + x * n + z * c]
            })
          )
    })
  d.ring(0x9aa2ab, [0, 0.03, 0], R - 0.03, 0.03, [PI / 2, 0, 0], 56)
  d.tube(0x23262b, [0, 0.04, 0], 0.46, 0.5, 0.05, undefined, 24, 0.1)
  const disc = d.finish(parent)
  return {
    rim,
    disc,
    dispose() {
      rim.geometry.dispose()
      disc.geometry.dispose()
    },
  }
}

const CSS = `
#menu:has(.garage){background:linear-gradient(90deg,#050a18f2,#060c1cc9 30%,transparent 56%),linear-gradient(0deg,#040818d9,transparent 27%)}
.garage{position:absolute;inset:0;overflow:hidden;--team:#ff4a14;touch-action:none}
.gSlash{position:absolute;left:-6rem;top:-2rem;bottom:-2rem;width:14.1rem;background:var(--team);transform:skewX(-9deg);transform-origin:top;box-shadow:1.1rem 0 0 #fff,1.5rem 0 0 #070d1d}
.gNum{position:absolute;left:5.2rem;top:50%;font:48rem/1 Rally;letter-spacing:-.05em;color:transparent;-webkit-text-stroke:.22rem var(--team);opacity:.26;transform:translateY(-54%) skewX(-9deg);white-space:nowrap}
.gInfo{position:absolute;left:max(11.2rem,8.2vw,calc(env(safe-area-inset-left) + 3rem));top:46%;transform:translateY(-50%);width:min(41rem,38vw)}
.gInfo h1{font-size:7.4rem;line-height:1;letter-spacing:.01em;margin:.1rem 0 .7rem;text-shadow:.32rem .32rem 0 var(--team)}
.gTag{display:flex;gap:1.1rem;align-items:center;font:1.5rem Rally;letter-spacing:.07em;text-transform:uppercase;transform:skewX(-9deg)}
.gTag b{font-weight:400;background:var(--team);color:#070d1d;padding:.32rem .95rem .28rem}
.gLine{font-size:1.72rem;line-height:1.42;color:#d6e1f3;margin:1.15rem 0 1.9rem;min-height:4.9rem;max-width:37rem}
.gStats{display:grid;gap:.62rem;margin-bottom:1.7rem}
.gStats>div{display:grid;grid-template-columns:12.6rem 1fr;align-items:center;font:1.36rem Rally;letter-spacing:.05em;text-transform:uppercase}
.gStats p{display:flex;gap:.26rem;transform:skewX(-14deg)}
.gStats i{flex:1;height:1.42rem;background:#22304dcc;box-shadow:inset 0 0 0 1px #8fa9d63b;transition:background .16s}
.gStats .trait{row-gap:.3rem}.gStats .trait span{line-height:1}.gStats .trait i{height:.8rem}.gStats small{grid-column:2;display:flex;justify-content:space-between;font-size:1.04rem;line-height:1;letter-spacing:.06em;color:#9fb0cf}.gStats .trait{margin-top:.35rem}.gStats small em{font-style:normal}
.gStats i.lit{background:linear-gradient(180deg,#ffffffb0,transparent 42%),var(--team);box-shadow:none}
.gCrew{font-size:1.45rem;color:#adbed5;min-height:2rem;margin-bottom:1.75rem}
.gCrew strong{color:#fff}
.garage .action{width:30rem}
.gRow{position:absolute;right:4rem;bottom:3.4rem;display:flex;gap:.7rem;align-items:flex-end}
.gRow button{width:7.4rem;height:6.3rem;transform:skewX(-9deg);border-radius:.42rem;background:linear-gradient(#1c2741ee,#0a1226f2);border:.16rem solid #a9c0ea45;border-bottom:.5rem solid var(--c);font:2.75rem Rally;color:#cfdaee;transition:transform .13s,height .13s}
.gRow button.on{height:7.7rem;background:var(--c);color:#070d1d;border-color:#fff;box-shadow:0 .5rem 1.6rem #0008}
.gRow .gArrow{width:4.2rem;border-bottom:.16rem solid #a9c0ea45;height:6.3rem}
.gPaint{position:absolute;right:4rem;bottom:13.2rem;width:51rem;text-align:right}
.gPaint p{display:inline-block;white-space:nowrap;padding:.5rem 1.2rem;background:#070d1dcc;border-radius:.38rem;margin:0 0 .8rem;font-size:1.5rem;color:#c3d0e8;}
.gPaint p b{font:400 1.75rem Rally;color:#fff;margin-right:.9rem}.gPaint p svg{width:1.5rem;height:1.5rem;fill:#ffcf3a;vertical-align:-.2rem;margin-right:.5rem}.gPaint p em{font-style:normal;color:#ffcf3a;margin-left:.9rem}
.gChips{display:flex;gap:.6rem;justify-content:flex-end}
.gChips button{position:relative;width:7.4rem;height:4.2rem;transform:skewX(-9deg);border-radius:.38rem;border:.16rem solid #a9c0ea45;background:linear-gradient(115deg,var(--a) 0 45%,var(--k) 45% 54%,var(--b) 54%);overflow:hidden}
.gChips .weave{background:linear-gradient(115deg,transparent 0 45%,var(--k) 45% 54%,transparent 54%),repeating-linear-gradient(45deg,#17191c 0 3px,#2b2f34 3px 6px)}
.gChips .lid{width:5.2rem;border-radius:2.4rem 2.4rem .6rem .6rem}.gChips .gap{width:1.2rem}
.gChips .on{border-color:#fff;box-shadow:0 0 0 .16rem #fff,0 .4rem 1.4rem #000a}
.gChips .shut:after{content:"";position:absolute;inset:0;background:#070d1dab}
.gChips svg{position:absolute;inset:0;margin:auto;width:1.9rem;height:1.9rem;fill:#fff;z-index:1;transform:skewX(9deg)}
.garage .action.wait{filter:saturate(.35)}
.gFlash{position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,var(--team) 47%,#fff 50%,var(--team) 53%,transparent 70%);opacity:0;pointer-events:none;mix-blend-mode:screen}
.garage.swap .gFlash{animation:gflash .42s ease-out}
.garage.swap h1,.garage.swap .gTag,.garage.swap .gLine,.garage.swap .gNum{animation:gin .3s ease-out}
@keyframes gflash{0%{opacity:.75;transform:translateX(-70%)}100%{opacity:0;transform:translateX(90%)}}
@keyframes gin{from{opacity:0;translate:-3.4rem 0}}
@media(max-aspect-ratio:1.15){
 #menu:has(.garage){background:linear-gradient(0deg,#050a18f5 38%,#060c1c99 58%,transparent 70%)}
 .gSlash,.gNum{display:none}
 .gInfo{left:7vw;right:7vw;width:auto;top:auto;bottom:24.5rem;transform:none}
 .garage .action{width:100%}
 .gLine{min-height:0;max-width:none}
 .gRow{left:7vw;right:7vw;bottom:6.4rem;justify-content:space-between}
 .gRow button{flex:1}
 .gPaint{left:7vw;right:7vw;width:auto;bottom:14.6rem;text-align:left}.gChips{justify-content:space-between}.gChips button{flex:1}.gChips .lid{flex:.75}.gChips .gap{width:.2rem}
 .garage .gStats{display:none}
 .garage .footer{bottom:2rem;left:7vw}
}
@media(max-height:520px) and (min-aspect-ratio:1.151){
 .gInfo{top:47%;width:44rem}.gInfo h1{font-size:5.6rem}.gLine{display:none}.gTag{margin-bottom:1.2rem}
 .gStats{gap:.5rem;margin-bottom:1rem}.gStats>div{font-size:1.62rem;grid-template-columns:15rem 1fr}.gCrew{font-size:1.7rem;margin-bottom:1rem}
 .gRow button{width:8.4rem}.gPaint p{font-size:1.75rem}.gChips button{height:5.4rem}.gChips .lid{width:6.4rem}
}
@media(pointer:coarse){.gRow button{min-width:40px;min-height:44px}.garage .action{min-height:44px}.garage .footer button{min-height:44px;padding-right:2rem}}
/* At phone widths six direct choices are easier to tap than eight crowded targets. */
@media(max-aspect-ratio:1.15) and (pointer:coarse){
 .gRow{bottom:max(6.4rem,50px)}
 .garage .footer{bottom:max(3px,6.4rem - 48px)}
 .gPaint{bottom:max(14.6rem,102px)}.gChips button{min-height:44px}
 .gInfo{bottom:max(24.5rem,186px)}
 .garage .action.on{transform:skewX(-9deg)}
}
@media(max-width:430px) and (max-aspect-ratio:1.15){
 .gRow .gArrow{display:none}
 .gRow button{min-width:0}
}
@media(min-aspect-ratio:.6) and (max-aspect-ratio:1.15){
 .gLine{display:none}
 .gInfo h1{font-size:5.6rem}
 .gTag,.gCrew,.gStats{margin-bottom:1rem}
 .gStats{margin-top:1.3rem;gap:.4rem}
}
@media(max-height:620px) and (max-aspect-ratio:1.15){
 .gLine{display:none}
 .gTag{margin-bottom:1rem}
 .gInfo h1{font-size:5.3rem}
}
@media(prefers-reduced-motion:reduce){.garage *{animation:none!important;transition:none!important}}`

export class Garage {
  constructor(host) {
    this.host = host
    this.on = false
  }
  open(opts) {
    const { view } = this.host,
      c = view.c
    if (!this.styled) {
      this.styled = document.createElement('style')
      this.styled.textContent = CSS
      document.head.append(this.styled)
    }
    this.opts = opts
    this.on = true
    this.at = c.at(-13.5)
    this.dir = this.at.a
    // Everything hangs from one group that borrows the light of the course, so it can leave as it came
    const g = (this.stage = new T.Group())
    g.name = 'garage'
    g.fog = view.scene.fog
    g.userData = { ...view.scene.userData, pack: [] }
    view.scene.add(g)
    this.top = this.at.y + 0.24
    this.table = turntable(g)
    for (const o of [this.table.rim, this.table.disc]) o.position.set(this.at.x, this.top - 0.045, this.at.z)
    this.karts = []
    this.look = worn(this.host.prefs, player())
    this.since = 9
    this.turn = 0
    this.drag = null
    this.wait = 0
    this.bring(player(), true)
    view.shot = { update: (dt) => this.update(dt), aim: (...a) => this.aim(...a), dispose() {}, skip() {} }
    this.draw()
    const root = el('menu')
    this.down = (e) => {
      if (!e.target.closest('button')) this.drag = [e.clientX, this.turn]
    }
    this.move = (e) => {
      if (this.drag) {
        this.turn = this.drag[1] + (e.clientX - this.drag[0]) * 0.011
        this.idle = 0
      }
    }
    this.up = () => {
      this.drag = null
    }
    root.addEventListener('pointerdown', this.down)
    addEventListener('pointermove', this.move)
    addEventListener('pointerup', this.up)
    addEventListener('pointercancel', this.up)
  }
  close() {
    if (!this.on) return
    const { view } = this.host
    this.on = false
    view.shot = null
    el('menu').removeEventListener('pointerdown', this.down)
    removeEventListener('pointermove', this.move)
    removeEventListener('pointerup', this.up)
    removeEventListener('pointercancel', this.up)
    view.scene.remove(this.stage)
    this.table.dispose()
    this.karts.forEach((m) => m.shade.geometry.dispose())
    // Kart geometry and maps are shared and stay cached for the race. Materials belong to this visit
    this.stage.traverse((o) => {
      if (o.isMesh && o !== this.table.rim && o !== this.table.disc) o.material.dispose()
    })
    this.stage = this.karts = this.table = null
  }
  bring(k, now = calm()) {
    const m = (this.karts[k] ??= makeKart(this.stage, k))
    this.leaving = now ? null : this.karts[this.now]
    m.paint(mix(k, ...this.look))
    this.now = k
    this.since = now ? 9 : 0
    this.idle = 0
    this.from = this.turn
    this.turn = 0
    this.karts.forEach((q) => {
      q.root.visible = q.shade.visible = q === m || q === this.leaving
    })
  }
  pick(k) {
    k = (k + 6) % 6
    if (k === player() || !KARTS[k]) return
    choose(k)
    this.look = worn(this.host.prefs, k)
    this.bring(k)
    this.host.sound('select')
    this.host.save(k)
    this.fill(true)
  }
  // Try on paint (what=0) or a helmet (what=1). What you own goes on for good, the rest is only a look
  try(what, i) {
    const k = player(),
      list = (what ? helmets : liveries)(k),
      { prefs } = this.host
    const n = list.length,
      d = i < this.look[what] ? n - 1 : 1
    i = (i + n) % n
    while (list[i].secret && !list[i].done(prefs)) i = (i + d) % n // prizes of the career stay out of sight until won
    if (i === this.look[what]) return
    this.look[what] = i
    this.idle = 0
    if (list[i].done(prefs)) {
      ;(prefs[what ? 'lids' : 'paint'] ??= {})[k] = list[i].id
      this.host.save(k)
    }
    this.karts[k].paint(mix(k, ...this.look))
    this.host.sound('select')
    this.last = what
    this.fill()
    this.flash()
  }
  flash() {
    const f = el('menu').querySelector('.gFlash')
    if (f) {
      f.style.animation = 'none'
      void f.offsetWidth
      f.style.animation = 'gflash .34s ease-out'
    }
  }
  chips() {
    const k = player(),
      { prefs } = this.host,
      team = hex(teams[k])
    const chip = (x, what, i) => {
      const own = x.done(prefs)
      return (
        '<button data-cmd="garage-' +
        (what ? 'lid' : 'paint') +
        i +
        '" class="' +
        (what ? 'lid ' : '') +
        (x.mode === 3 && !what ? 'weave ' : '') +
        (i === this.look[what] ? 'on ' : '') +
        (own ? '' : 'shut') +
        '" style="--a:' +
        (x.mode ? hex(x.a) : team) +
        ';--b:' +
        (x.mode ? hex(x.b) : '#d9dce0') +
        ';--k:' +
        (x.mode ? hex(x.c) : '#14181f') +
        '" aria-label="' +
        x.name +
        (own ? '' : ', locked. ' + x.how) +
        '">' +
        (own ? '' : LOCK) +
        '</button>'
      )
    }
    const show = (what) => (x, i) => (x.secret && !x.done(prefs) ? '' : chip(x, what, i))
    return liveries(k).map(show(0)).join('') + '<span class="gap"></span>' + helmets(k).map(show(1)).join('')
  }
  note() {
    const k = player(),
      { prefs } = this.host,
      on = [liveries(k)[this.look[0]], helmets(k)[this.look[1]]],
      shut = on.filter((x) => !x.done(prefs))
    // Say how to earn what is locked; the piece just tried on comes first
    const x = shut.length ? (shut.includes(on[this.last || 0]) ? on[this.last || 0] : shut[0]) : null
    return x
      ? '<b>' + x.name + '</b>' + LOCK + x.how + (x.part(prefs) ? '<em>' + x.part(prefs) + '</em>' : '')
      : '<b>' + on[0].name + '</b>' + (on[1].mode ? on[1].name + ' helmet' : '')
  }
  draw() {
    const { opts } = this,
      { touch } = this.host,
      cells = '<i></i>'.repeat(SEG)
    this.host.screen(
      'garage',
      '<section class="garage"><div class="gSlash"></div><div class="gNum"></div><div class="gFlash"></div><div class="gInfo"><div class="head">' +
        opts.head +
        '</div>' +
        '<h1></h1><div class="gTag"></div><p class="gLine"></p><div class="gStats">' +
        STATS.map(([, n]) => '<div><span>' + n + '</span><p>' + cells + '</p></div>').join('') +
        TRAITS.map(
          ([, n, a, b]) =>
            '<div class="trait"><span>' +
            n +
            '</span><p>' +
            cells +
            '</p><small><em>' +
            a +
            '</em><em>' +
            b +
            '</em></small></div>'
        ).join('') +
        '</div><p class="gCrew"></p>' +
        '<div class="menuList"><button data-cmd="garage-go" class="action on"><span>' +
        icon('flag') +
        opts.go +
        '</span></button></div></div>' +
        '<div class="gPaint"><p></p><div class="gChips"></div></div><div class="gRow"><button class="gArrow" data-cmd="garage-prev" aria-label="Previous kart">' +
        icon('left') +
        '</button>' +
        KARTS.map(
          (q, i) =>
            '<button data-cmd="garage-' +
            i +
            '" style="--c:' +
            q.color +
            '" aria-label="' +
            q.name +
            '">' +
            q.num +
            '</button>'
        ).join('') +
        '<button class="gArrow" data-cmd="garage-next" aria-label="Next kart">' +
        icon('right') +
        '</button></div>' +
        '<div class="footer"><button data-cmd="garage-back">' +
        (touch ? icon('back') : key('Esc')) +
        ' Back</button><button class="keys" data-cmd="garage-next">' +
        key(icon('left')) +
        key(icon('right')) +
        ' Kart</button><button class="keys" data-cmd="garage-coat">' +
        key(icon('up')) +
        key(icon('down')) +
        ' Paint</button><button class="keys" data-cmd="garage-hat">' +
        key('Tab') +
        ' Helmet</button></div></section>'
    )
    requestAnimationFrame(() => this.on && this.fill())
    this.fill(false, true)
  }
  fill(swap, empty) {
    const k = KARTS[player()],
      q = (s) => el('menu').querySelector(s),
      root = q('.garage')
    if (!root) return
    root.style.setProperty('--team', k.color)
    q('.gNum').textContent = k.num
    q('.gInfo h1').textContent = k.name
    q('.gTag').innerHTML = '<b>' + k.num + '</b>' + k.kind
    q('.gLine').textContent = k.line
    q('.gCrew').innerHTML = player()
      ? '<strong>' + k.driver + '</strong> lends it to you and takes Kestrel'
      : 'Your own kart. The five rivals drive theirs'
    q('.gPaint p').innerHTML = this.note()
    q('.gChips').innerHTML = this.chips()
    const have = worn(this.host.prefs, player()),
      shut = have[0] !== this.look[0] || have[1] !== this.look[1]
    if (shut)
      q('.gCrew').innerHTML =
        'Still locked. You race in <strong>' +
        liveries(player())[have[0]].name.toLowerCase() +
        (have[0] === this.look[0] ? ', ' + helmets(player())[have[1]].name.toLowerCase() : '') +
        '</strong>'
    const rows = root.querySelectorAll('.gStats p')
    if (!empty)
      STATS.forEach(([s], i) => {
        const n = bars(s, k.tune[s])
        ;[...rows[i].children].forEach((b, j) => {
          b.className = j < n ? 'lit' : ''
          b.style.transitionDelay = (j < n ? j * 13 : 0) + 'ms'
        })
      })
    if (!empty)
      TRAITS.forEach(([s], i) => {
        const n = mark(s, k.tune[s])
        ;[...rows[STATS.length + i].children].forEach((b, j) => {
          b.className = Math.abs(j - n) < 2 ? 'lit' : ''
          b.style.transitionDelay = '0ms'
        })
      })
    root
      .querySelectorAll('.gRow button:not(.gArrow)')
      .forEach((b, i) => b.classList.toggle('on', i === player()))
    if (swap) {
      root.classList.remove('swap')
      void root.offsetWidth
      root.classList.add('swap')
    }
  }
  command(name) {
    if (!this.on || !name?.startsWith('garage-')) return false
    const k = name.slice(7),
      { opts } = this
    if (k === 'go') {
      wear(this.host.prefs)
      this.close()
      this.host.sound('start')
      opts.start()
    } else if (k === 'back') {
      this.close()
      this.host.sound('select')
      opts.back()
    } else if (/^(paint|lid)\d/.test(k)) this.try(+(k[0] === 'l'), +k.at(-1))
    else if (k === 'coat') this.try(0, this.look[0] + 1)
    else if (k === 'hat') this.try(1, this.look[1] + 1)
    else this.pick(k === 'next' ? player() + 1 : k === 'prev' ? player() - 1 : +k)
    return true
  }
  press(code) {
    if (!this.on) return false
    if (code === 'Escape' || code === 'KeyP') return this.command('garage-back')
    if (code === 'Enter' || code === 'Space') return this.command('garage-go')
    if (code === 'ArrowRight' || code === 'KeyD') this.pick(player() + 1)
    if (code === 'ArrowLeft' || code === 'KeyA') this.pick(player() - 1)
    if (code === 'ArrowDown' || code === 'KeyS') this.try(0, this.look[0] + 1)
    if (code === 'ArrowUp' || code === 'KeyW') this.try(0, this.look[0] - 1)
    if (code === 'Tab') this.try(1, this.look[1] + 1)
    if (/^Digit[1-6]$/.test(code)) this.pick(+code[5] - 1)
    return true
  }
  update(dt) {
    this.since += dt
    this.idle += dt
    if (!this.drag && !calm() && this.idle > 1.1) this.turn += dt * 0.3 * clamp((this.idle - 1.1) / 1.5)
    // Build the other karts one at a time while nobody is waiting. The race needs them all anyway
    if (this.since > 0.7 && ++this.wait % 3 === 0) {
      const next = KARTS.findIndex((_, i) => !this.karts[i])
      if (next >= 0 && this.making !== next) {
        this.making = next
        this.work = models([next], true)
      }
      if (next >= 0 && this.work.next().done) {
        const m = (this.karts[next] = makeKart(this.stage, next))
        m.root.visible = m.shade.visible = false
      } // in bites, 120 to 300 ms at one go otherwise
    }
  }
  place(m, yaw, along, t, speed, boost, fade) {
    const { x, z } = this.at,
      y = this.top
    m.root.position.set(x + Math.sin(yaw) * along, y - 0.045, z + Math.cos(yaw) * along)
    m.root.rotation.set(0, yaw, 0, 'YXZ')
    m.shade.position.set(m.root.position.x, y + 0.02, m.root.position.z)
    m.shade.rotation.set(-PI / 2, 0, 0)
    m.shade.material.opacity = 0.95
    m.uniforms.fade.value = fade
    m.animate(t, 0, along / 0.55, speed, boost, 0)
  }
  // Out: a burst of flame, straight off the table and past the camera. In: rolls up from behind and dips its nose
  aim(cam, w, h, t) {
    const A = this.dir,
      thin = w / h < 1.15,
      hero = -A + HERO // at yaw -A the nose points back down the road, at the camera
    const k = out(this.since / 0.62),
      yaw = hero + this.turn
    this.table.disc.rotation.y = yaw
    if (this.leaving) {
      const u = this.since / 0.4,
        m = this.leaving
      if (u < 1) this.place(m, hero + this.from, 13 * u * u, t, 0.5 + u, true, 1 - clamp((u - 0.45) / 0.5))
      else {
        m.root.visible = m.shade.visible = false
        this.leaving = null
      }
    }
    this.place(
      this.karts[this.now],
      yaw,
      (k - 1) * 8.5,
      t,
      this.since < 0.62 ? 0.75 * (1 - k) : 0,
      false,
      clamp(this.since / 0.16)
    )
    const fx = Math.sin(A),
      fz = -Math.cos(A),
      D = thin ? Math.max(10.4, (5.9 * h) / w) : 8.7,
      side = 0.5 + (calm() ? 0 : 0.22 * Math.sin(t * 0.31))
    cam.clearViewOffset()
    cam.position.set(
      this.at.x - fx * D - fz * side,
      this.top + 1.62 + 0.05 * Math.sin(t * 0.43),
      this.at.z - fz * D + fx * side
    )
    cam.lookAt(this.at.x, this.top + 0.98, this.at.z)
    cam.fov = thin ? 50 : 36 + Math.max(0, 1.7 - w / h) * 30
    if (thin) cam.setViewOffset(w, h, 0, 0.23 * h, w, h)
    else cam.setViewOffset(w, h, -0.205 * w, 0, w, h)
  }
}
