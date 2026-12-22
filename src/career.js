// The career: nine stops on the way in from the outermost moon to Jupiter. No story, no lives. First the rules, the save and
// the numbers, which node can test; then the screen, class Career, which flies through voyage.js.
//   STOPS[i]              {id, name, course | cup, duel | final}. voyage.js knows the view by the same id
//   passed(prefs,i)       has this stop been won. here(prefs): the next one to win, 9 when all are
//   opens(id)             the duel that opens a bonus run, or -1. unlocked(prefs,id): may this course be raced outside the career
//   spec(prefs,i,...)     what host.play() needs to run it
//   settle(prefs,i,res)   writes a result down, true when it counted
//   complete(prefs)       {all,career,cup,medals} in per cent
//   slide(race), tally(prefs,race,kart)   the few numbers the credits are made of
// A cup already on the shelf counts. The other stops are in the save as prefs.career={won:[ids]}
import { CUP, trophy } from './cups.js'
import { globe } from './globes.js'
import { Course, moons, COURSES, JUNIPER, STEP, title, sub } from './course.js'
import { DRIVERS } from './rivals.js'
import { KARTS, player } from './karts.js'
import { diagram, el, icon, key, place } from './ui.js'
import { coin, won, medalStyle } from './medals.js'
import { makeCanvas, random } from './mesh.js'
import { portrait } from './finale.js'
import { Voyage, calm } from './voyage.js'
import { Ending, gild } from './ending.js'
import { career as cue, ending } from './score.js'
import { liveries, mix, worn } from './liveries.js'
export { meet } from './karts.js'

const race = (id, course, kart, line) => ({ id, course, kart, name: moons[course].name, need: 3, line })
const duel = (id, course, rival, line) => ({
  id,
  duel: true,
  course,
  rival,
  get driver() {
    return DRIVERS[rival]
  },
  get kart() {
    return KARTS[rival + 1]
  },
  get name() {
    return this.driver.name
  },
  need: 1,
  line,
})
export const STOPS = [
  race('callisto', 3, 1, 'The oldest ground there is. Everybody starts somewhere.'),
  race('ganymede', 2, 2, 'Bigger than Mercury, with lights of its own in the sky.'),
  race('europa', 1, 3, 'Bright ice, and a whole ocean under it.'),
  duel('under', 4, 0, 'Clean lines, no mistakes. Waits for yours.'),
  race('io', 0, 4, 'Four hundred volcanoes, and Jupiter never lets go.'),
  duel('tube', 5, 1, 'All throttle. Never lifts, not even for lava.'),
  {
    id: 'galilean',
    cup: CUP,
    name: CUP.name,
    kart: 5,
    need: 3,
    line: 'All four moons in a row, and everyone is watching.',
  },
  duel('ring', 6, 3, 'Drives sideways where there is nothing to fall on.'),
  {
    id: 'final',
    final: true,
    course: JUNIPER,
    name: 'Juniper Heights',
    need: 1,
    line: 'Three laps through quiet streets. Night falls on the last.',
  },
]
const book = (prefs) => (prefs.career ??= { won: [] })
export function passed(prefs, i) {
  const s = STOPS[i]
  return s.cup ? trophy(prefs) > 0 : !!prefs.career?.won.includes(s.id)
}
export const opens = (id) => STOPS.findIndex((s) => s.duel && s.course === id)
export const unlocked = (prefs, id) => {
  const i = opens(id)
  return i < 0 || !!prefs.open?.includes(id) || won(prefs, id) > 0 || passed(prefs, i)
}
export function here(prefs) {
  let i = 0
  while (i < STOPS.length && passed(prefs, i)) i++
  return i
}
export const finished = (prefs) => passed(prefs, STOPS.length - 1)
export const line = (prefs) => {
  const n = here(prefs)
  return finished(prefs)
    ? complete(prefs).all + '% complete'
    : 'Stop ' + Math.min(STOPS.length, n + 1) + ' of ' + STOPS.length
}
export function settle(prefs, i, result) {
  const s = STOPS[i],
    c = book(prefs)
  if (!s.cup && result?.won && !c.won.includes(s.id)) {
    c.won.push(s.id)
    // The career screen says what it brings, so news() need not
    prefs.seen = [
      ...(prefs.seen ?? []),
      ...(s.kart ? [s.kart + '-heritage'] : KARTS.map((_, k) => k + '-' + s.id)),
    ]
  }
  return passed(prefs, i)
}
// A cup won on a hard level counts for the easier ones too. Gold is all a medal has to be
export function complete(prefs) {
  const career = STOPS.filter((_, i) => passed(prefs, i)).length / STOPS.length
  let cup = 0
  for (let l = 0; l < 4; l++) if (prefs.cups?.[l] === 1) cup = (l + 1) / 4
  let medals = 0
  for (const i of COURSES) medals += Math.min(3, won(prefs, i)) / 3 / COURSES.length
  const all = 40 * career + 20 * cup + 40 * medals
  return {
    all: all >= 99.999 ? 100 : Math.min(99, Math.floor(all + 1e-6)),
    career: Math.round(career * 100),
    cup: Math.round(cup * 100),
    medals: Math.round(medals * 100),
  }
}
export function full(prefs) {
  return finished(prefs) && complete(prefs).all === 100
}

// What the garage gets out of it, the same for all six karts. secret: not shown before it is won. liveries.js adds them to its lists
const own = (id, how) => ({
  id,
  how,
  secret: true,
  part: () => '',
  done: (p) => !!p.career?.won.includes(id),
})
export const LIDS = [
  {
    name: 'Marrow',
    mode: 2,
    a: 0x0c70c8,
    b: 0xe6ebef,
    c: 0x0d1a33,
    ...own('under', 'Beat Vex Marrow in the career'),
  },
  {
    name: 'Rook',
    mode: 3,
    a: 0xe2a010,
    b: 0x17181a,
    c: 0xefe8d6,
    ...own('tube', 'Beat Ilse Rook in the career'),
  },
  {
    name: 'Quill',
    mode: 5,
    a: 0xb01230,
    b: 0x121315,
    c: 0xd79a3a,
    ...own('ring', 'Beat Sable Quill in the career'),
  },
]
export const PAINTS = [
  {
    name: 'Juniper night',
    mode: 1,
    a: 0x0e1b3a,
    b: 0xd9a441,
    c: 0xf3e6c8,
    ...own('final', 'Win the career'),
  },
  {
    id: 'orbit',
    name: 'Full orbit',
    mode: 2,
    a: 0xd6a647,
    b: 0x101114,
    c: 0xf4ead2,
    secret: true,
    how: 'Complete everything',
    part: (p) => complete(p).all + '%',
    done: full,
  },
]

// Metres on the road, and metres of it sideways
let slid = 0
export function slide(race) {
  const p = race.player
  if (p.drift) slid += Math.abs(p.speed) * STEP
}
export const fresh = () => ({ races: 0, wins: 0, drift: 0, time: 0, karts: [0, 0, 0, 0, 0, 0] })
export function tally(prefs, race, kart) {
  const t = (prefs.tally ??= fresh()),
    solo = !race.cars.length
  if (!solo) {
    t.races++
    if (race.place === 1) t.wins++
  }
  t.drift = Math.round(t.drift + slid)
  slid = 0
  t.time = Math.round((t.time + race.time) * 10) / 10
  t.karts[kart] = Math.round((t.karts[kart] || 0) + race.laps * race.course.len)
}

// ---- The screen ----------------------------------------------------------------------------------------------------
const CSS = `
#menu:has(.career){background:linear-gradient(90deg,#02040cf5,#040817d9 25%,#04081766 41%,transparent 54%),linear-gradient(0deg,#02040ce8,#02040c8c 15%,transparent 29%)}
.career{position:absolute;inset:0;overflow:hidden;touch-action:none}
.cPane{position:absolute;left:max(6.9vw,calc(env(safe-area-inset-left) + 2rem));top:40%;transform:translateY(-50%);width:44rem}
.cPane h1{font-size:5.1rem;line-height:1;letter-spacing:.01em;margin:.2rem 0 .9rem;text-shadow:0 .3rem .7rem #000;white-space:nowrap}.cPane h1.long{font-size:4.5rem;letter-spacing:0;line-height:1.13}
.cLine{font-size:1.62rem;line-height:1.42;color:#cfdaee;max-width:44rem;margin-bottom:1.5rem;min-height:2.3rem}
.cCard{display:flex;align-items:stretch;gap:1.5rem;margin-bottom:1.5rem;min-height:11.4rem}
.cLegs{display:grid;grid-template-columns:repeat(4,1fr);gap:.55rem;width:100%}
.cLegs div,.cMap,.career .choice button,.cArrow,.career .action.shut{background:linear-gradient(170deg,#ffffff2e,#ffffff08 30%,#0000 55%,#00000070),var(--steel),#454b55;border:.14rem solid;border-color:#a9b2be #6c7580 #23272e #7f8893;box-shadow:inset 0 .1rem #ffffff3d,inset 0 -.12rem .2rem #0008,0 .45rem 1.1rem #000a}
.cLegs div,.cFace,.cMap{position:relative;border-radius:.45rem}.cFace{border:.14rem solid;border-color:#a9b2be #6c7580 #23272e #7f8893;box-shadow:0 .45rem 1.1rem #000a}
.cLegs div:before,.cMap:before{content:"";position:absolute;inset:.42rem .42rem auto;height:7.9rem;border-radius:.3rem;background:linear-gradient(#0a0d13,#1a2029);box-shadow:inset 0 .22rem .5rem #000d,0 1px #ffffff38}.cMap:before{height:auto;bottom:.42rem}.cLegs .globe,.cMap svg{position:relative}
#menu:has(.reel){background:none}.reel{position:absolute;inset:0;pointer-events:none}.reel:before{content:"";position:absolute;inset:0;background:linear-gradient(92deg,#04081adb 0%,#090b2080 27%,transparent 49%),linear-gradient(0deg,#050817a6,transparent 19%);opacity:0;transition:opacity 2.5s}.reel:has(.logo):before,.reel:has(.count):before{opacity:1}
.reel .count{position:absolute;left:max(7.6vw,(100vw - 152rem)/2);top:50%;transform:translateY(-50%);animation:cUp .5s cubic-bezier(.2,.8,.2,1)}.reel .count .head{font-size:2.5rem;margin:0 0 .4rem .4rem}.reel .count h1{margin:0;line-height:.95;white-space:nowrap;text-shadow:0 .5rem .1rem #0009,0 0 5rem #000b}
.reel .logo{animation:cIn 1.6s ease-out both}.home.after .menuList,#menu:has(.home.after) .footer{animation:cIn 1.8s .3s ease-out both}@keyframes cUp{from{opacity:0;transform:translate(-3rem,-50%)}}@keyframes cIn{from{opacity:0}}
@media(max-aspect-ratio:1.15){.reel .count{top:auto;bottom:12%}}
.career .choice button:hover,.cArrow:hover{color:var(--gold);border-top-color:#ffdf8c}.career .action.shut{color:#0f1216;text-shadow:0 1px #ffffff59;filter:none;background:linear-gradient(170deg,#ffffff66,#ffffff1f 40%,#0000 55%,#0005),var(--steel),#8b929c}
.cLegs div{padding:1rem .3rem .7rem;text-align:center;font:1.16rem Rally;letter-spacing:.03em;white-space:nowrap}
.cLegs .globe{display:block;width:6.4rem;height:6.4rem;margin:0 auto 1.15rem}
.cLegs .coin{position:absolute;right:.4rem;top:.4rem;width:1.9rem;height:1.9rem}
.cFace{width:12.6rem;flex:none;overflow:hidden;background:radial-gradient(circle at 34% 24%,var(--team),#0b1020 74%)}
.cFace img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cFace:after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,#ffffff38,transparent 32%),linear-gradient(0deg,#050914b0,transparent 34%)}
.cWho{align-self:center;font:1.38rem Rally;letter-spacing:.05em;text-transform:uppercase;line-height:1.25;display:grid;gap:.75rem}
.cWho b{font-weight:400;font-size:2.3rem;color:#fff}.cWho span{color:#adbed5}
.cWho .cTag{justify-self:start;background:var(--team);color:#070d1d;padding:.35rem .95rem .28rem;transform:skewX(-9deg)}
.cMap{width:16rem;flex:none;display:grid;place-items:center;padding:1rem}.cMap svg{width:11rem;height:9.4rem}
.cGoal{display:flex;align-items:center;gap:1.2rem;font-size:1.55rem;color:#fff;border-top:1px solid #b7e0ff33;padding:.85rem 0}
.cGoal.prize{border-bottom:1px solid #b7e0ff33;margin-bottom:.6rem}
.cGoal small{font:1.18rem Rally;letter-spacing:.1em;text-transform:uppercase;color:var(--gold);width:8.2rem;flex:none}
.cGoal .got{color:#ffd45e}.cGoal svg{width:1.7rem;height:1.7rem;margin-right:.5rem;color:#ffd45e}
.career .choice{padding:.5rem 0 .8rem}.career .choice button{height:3.3rem}.career .action{width:30rem}.cActs{display:flex;gap:1.4rem}.cActs .action+.action{width:16rem;font-size:1.5rem}
.cRail{position:absolute;left:max(6.9vw,calc(env(safe-area-inset-left) + 2rem));right:29rem;bottom:8.3rem;height:6rem;display:grid;grid-template-columns:repeat(9,1fr);align-items:center;justify-items:center}
.cBar{position:absolute;left:calc(100%/18);right:calc(100%/18);top:calc(50% - .42rem);height:.84rem;border-radius:.42rem;background:linear-gradient(#f2f6fa,#97a3b2 34%,#2d3541 52%,#6c7886 80%,#aeb9c6);box-shadow:0 .3rem .7rem #000a}
.cBar i{position:absolute;left:0;top:0;bottom:0;border-radius:inherit;background:linear-gradient(#fffbe0,#ffd65c 34%,#a35a08 52%,#ef9d1c 80%,#ffdc7d);box-shadow:0 0 1rem #ffab2a8c;transition:width 1.2s cubic-bezier(.3,.1,.2,1)}
.cRail button{position:relative;width:5.1rem;height:5.1rem;border-radius:50%;background:conic-gradient(from 215deg,#fdfeff,#8b96a6 9%,#2b3340 21%,#a5b0bf 33%,#fff 42%,#67727f 54%,#1c222c 66%,#b9c4d1 80%,#fdfeff);box-shadow:0 .5rem 1rem #000a;transition:transform .22s cubic-bezier(.2,1.5,.4,1),filter .2s}
.cRail button:before{content:"";position:absolute;inset:.48rem;border-radius:50%;background:radial-gradient(circle at 36% 26%,#34415f,#0a1020 72%);box-shadow:inset 0 .3rem .6rem #000c,0 0 0 1px #05080f}
.cRail button.done{background:conic-gradient(from 215deg,#fffdf0,#d99c2c 9%,#5a2f06 21%,#f0bd4e 33%,#fff6cf 42%,#b06d14 54%,#3d2005 66%,#ffd66c 80%,#fffdf0)}
.cRail button.done:before{background:radial-gradient(circle at 36% 26%,#5b4a2c,#140f0c 74%)}
.cRail button.shut{filter:brightness(.62) saturate(.4)}
.cRail button img,.cRail button svg{position:absolute;inset:.62rem;width:calc(100% - 1.24rem);height:calc(100% - 1.24rem);border-radius:50%;object-fit:cover;color:#8b98b3}
.cRail button .pot_{inset:.55rem;width:calc(100% - 1.1rem);height:calc(100% - 1.1rem);border-radius:0;object-fit:contain}
.cRail button svg{padding:.45rem}.cRail button.shut img:not(.pot_){filter:brightness(.45) saturate(.25)}
.cRail button.on{transform:scale(1.32) translateY(-.35rem);z-index:1;box-shadow:0 0 0 .28rem #ffcf3a,0 0 2.2rem #ffb52a99,0 .7rem 1.4rem #000c;filter:none}
.cRail button.next:not(.on):after{content:"";position:absolute;inset:-.45rem;border-radius:50%;border:.2rem solid #8fd6ff;animation:cping 1.9s ease-out infinite}
.cRail button.pop{animation:cpop .9s cubic-bezier(.2,1.2,.3,1)}
@keyframes cping{from{opacity:.95;transform:scale(.92)}to{opacity:0;transform:scale(1.35)}}
@keyframes cpop{0%{transform:scale(3.2);opacity:0;filter:brightness(4)}45%{transform:scale(1.2);opacity:1;filter:brightness(2.4)}100%{filter:brightness(1)}}
.cSum{position:absolute;right:max(4rem,calc(env(safe-area-inset-right) + 2rem));bottom:7.6rem;width:21rem;display:grid;grid-template-columns:auto 1fr;gap:0 1.5rem;align-items:center;text-shadow:0 .2rem .5rem #000}
.cSum b{font:400 4.3rem/1 Rally;letter-spacing:-.01em;transform:skewX(-9deg)}.cSum b small{font-size:.5em;margin-left:.15rem;color:var(--gold)}
.cSum div{display:grid;gap:.42rem}.cSum p{display:grid;grid-template-columns:5.9rem 1fr;align-items:center;font:1.04rem Rally;letter-spacing:.07em;text-transform:uppercase;color:#c3d0e8}
.cSum p i{height:.62rem;background:#22304dcc;box-shadow:inset 0 0 0 1px #8fa9d63b;transform:skewX(-14deg);position:relative;overflow:hidden}.cSum p i:before{content:"";position:absolute;inset:0;width:var(--k);background:linear-gradient(180deg,#ffffffb0,transparent 42%),#ffb515}
.career .footer{bottom:2.8rem}
.cActs [data-cmd=career-film]{padding-right:3.6rem}#utility{transition:opacity .8s}body:has(.reel) #utility{opacity:0;pointer-events:none;transition:none}.career:has(.cCheer) .cArrow{opacity:0;pointer-events:none}.cArrow{position:absolute;top:44%;width:5rem;height:7rem;display:none;place-items:center;border-radius:.6rem;transform:skewX(-9deg);opacity:.86}.cArrow svg{width:2.4rem}
.cCheer{position:absolute;left:66%;top:9%;transform:translateX(-50%);text-align:center;text-shadow:0 .3rem 1rem #000;pointer-events:none;animation:ccheer .5s cubic-bezier(.2,1.3,.4,1)}
.cCheer h2{font-size:4.6rem;color:#fff}.cCheer p{font-size:1.75rem;color:#ffe3a0;margin-top:.5rem}.cCheer img{width:17rem;height:17rem;object-fit:contain;filter:drop-shadow(0 1rem 1.6rem #000c)}
@keyframes ccheer{from{opacity:0;transform:translateX(-50%) scale(1.5)}}
.career.swap .cPane>*{animation:cin .34s ease-out backwards}.career.swap .cPane>:nth-child(n+3){animation-delay:.05s}.career.swap .cPane>:nth-child(n+5){animation-delay:.1s}
@keyframes cin{from{opacity:0;translate:-3rem 0}}
@media(max-aspect-ratio:1.15){
 #menu:has(.career){background:linear-gradient(0deg,#02040cf7 34%,#040817c9 50%,transparent 64%)}
 .cPane{left:7vw;right:7vw;width:auto;top:auto;bottom:15rem;transform:none}.cPane h1,.cPane h1.long{font-size:4.6rem}
 .cRail{left:4vw;right:4vw;bottom:7.6rem;height:5rem}.cRail button{width:min(4.7rem,7.6vw);height:min(4.7rem,7.6vw)}.cRail button:before{inset:.36rem}.cRail button img,.cRail button svg{inset:.45rem;width:calc(100% - .9rem);height:calc(100% - .9rem)}
 .cSum{top:2.8rem;bottom:auto;left:7vw;right:auto;width:24rem}
 .career .action{width:100%}.cActs{display:grid}.cActs .action+.action{width:100%}
 .career .footer{left:7vw;bottom:2.4rem}.cArrow{display:grid;top:30%}.cArrow.l{left:3vw}.cArrow.r{right:3vw}
 .cCheer{left:50%;top:12%}
}
@media(max-height:520px) and (min-aspect-ratio:1.151){
 .cPane{top:40%;width:46rem}.cPane h1,.cPane h1.long{font-size:4.1rem;margin-bottom:.6rem}.cLine{display:none}.cCard{min-height:8.4rem;margin-bottom:.8rem}.cLegs .globe{width:4.6rem;height:4.6rem;margin-bottom:.8rem}.cLegs div:before{height:5.5rem;inset:.3rem .3rem auto}.cLegs div{padding:.6rem .4rem .5rem}.cFace{width:9rem}.cMap{padding:.4rem}.cMap svg{width:8rem;height:7rem}
 .cGoal{padding:.5rem 0}.cGoal.prize{display:none}.career .choice{padding:.3rem 0 .5rem}.career .action{min-height:max(44px,4.6rem)}
 .cRail{bottom:5.6rem;height:5rem}.cSum{bottom:5rem}.career .footer{bottom:1.6rem}
}
@media(pointer:coarse){.career .choice button{min-width:44px;min-height:44px}.career .action{min-height:46px}.career .footer button{min-height:40px;padding-right:2rem}.cArrow{display:grid;min-width:44px;min-height:52px}.cArrow.l{left:56%}.cArrow.r{right:2%}}
@media(pointer:coarse) and (max-height:520px) and (min-aspect-ratio:1.151){.cPane{top:37%}.cRail,.cSum{bottom:max(8rem,54px)}.career .footer{bottom:4px}}
@media(pointer:coarse) and (max-aspect-ratio:1.15){.cArrow.l{left:3vw}.cPane{bottom:max(15rem,104px)}.cRail{bottom:max(7.6rem,52px)}.career .footer{bottom:4px}}
@media(prefers-reduced-motion:reduce){.career *{animation:none!important;transition:none!important}}`
// Brushed steel for the plates, one small tile: every line of pixels a run of scratches
function steel() {
  const n = 180,
    g = makeCanvas(n, n),
    r = random(5)
  for (let y = 0; y < n; y++)
    for (let k = 0; k < 5; k++) {
      const x = r() * n,
        w = 20 + r() * n * 0.8,
        v = r()
      g.fillStyle =
        v > 0.5 ? 'rgba(255,255,255,' + (v - 0.5) * 0.2 + ')' : 'rgba(0,0,0,' + (0.5 - v) * 0.3 + ')'
      g.fillRect(x, y, w, 1)
      g.fillRect(x - n, y, w, 1)
    }
  return 'url(' + g.canvas.toDataURL() + ')'
}
const faces = new Map(),
  METALS = ['', 'bronze', 'silver', 'gold']
const sketches = new Map(),
  sketch = (id) => sketches.get(id) ?? sketches.set(id, diagram(new Course(id))).get(id)
const span = (s) => (s.duel ? 'One lap' : 'Three laps')
const prize = (s) =>
  s.duel
    ? title(s.course) + ', and ' + s.driver.name.split(' ')[1] + "'s helmet"
    : s.final
      ? 'The night paint, and the way home'
      : (s.cup ? 'The trophy, and ' : '') + KARTS[s.kart].name + ' in heritage paint'

export class Career {
  constructor(host) {
    this.host = host
    host.view.won = finished(host.prefs)
    host.learn?.('career', cue)
    host.learn?.('ending', ending)
    this.on = false
    this.at = null
  }
  line() {
    return line(this.host.prefs)
  }
  face(what) {
    // a driver by kart number, or a trophy by metal
    if (!faces.has(what)) faces.set(what, portrait(this.host.view.gl, what))
    return faces.get(what)
  }
  rider(s) {
    const k = s.rival + 1
    return k === player() ? 0 : k
  } // whoever owns the kart you took drives Kestrel
  states() {
    const { prefs } = this.host,
      n = here(prefs)
    return STOPS.map((_, i) => (i < n ? 2 : i === n ? 1 : 0))
  }
  open(cheer, at) {
    const { view, prefs } = this.host
    if (!this.styled) {
      this.styled = document.createElement('style')
      this.styled.textContent = CSS + '.career{--steel:' + steel() + '}'
      document.head.append(this.styled)
    }
    medalStyle()
    this.on = true
    this.cheer = null
    this.clock = 0
    const next = Math.min(here(prefs), STOPS.length - 1)
    this.at =
      cheer ??
      at ??
      (this.at !== null && passed(prefs, this.at) && this.at < next && this.replay ? this.at : next)
    this.replay = false
    const v = (this.voyage = new Voyage(view.gl, view.sky.dome.material.uniforms.stars.value)),
      stage = (scene) => v.build(scene)
    stage.scenery = v.scenery
    view.load(view.c ?? new Course(0), null, false, stage)
    v.mark(this.states())
    v.fly(this.at - (calm() ? 0 : 0.5), true)
    v.fly(this.at)
    this.shot = view.shot = {
      update: (dt) => this.update(dt),
      aim: (...a) => v.aim(...a),
      skip() {},
      dispose() {},
    }
    this.host.music?.('career')
    this.draw()
    if (cheer !== undefined) this.celebrate(cheer)
    const root = el('menu')
    this.down = (e) => {
      if (!e.target.closest('button')) this.drag = [e.clientX, e.clientY]
    }
    this.up = (e) => {
      if (!this.drag) return
      const dx = e.clientX - this.drag[0],
        dy = e.clientY - this.drag[1]
      this.drag = null
      if (Math.abs(dx) > 36 && Math.abs(dx) > 1.4 * Math.abs(dy)) return this.go(this.at + (dx < 0 ? 1 : -1))
      const r = root.querySelector('.cRail').getBoundingClientRect(),
        k = (e.clientX - r.left) / r.width // a thumb beside a stop means that stop
      if (
        Math.hypot(dx, dy) < 12 &&
        k >= 0 &&
        k < 1 &&
        Math.abs(e.clientY - r.top - r.height / 2) < Math.max(26, r.height * 0.6)
      )
        this.go(Math.floor(k * STOPS.length))
    }
    root.addEventListener('pointerdown', this.down)
    addEventListener('pointerup', this.up)
  }
  close() {
    if (!this.on) return
    this.on = false
    el('menu').removeEventListener('pointerdown', this.down)
    removeEventListener('pointerup', this.up)
    if (this.host.view.shot === this.shot) this.host.view.shot = null
  }
  update(dt) {
    this.voyage.update(dt)
    this.clock += dt
    if (this.cheer && this.clock > this.cheer.until) this.onward()
  }
  onward() {
    const { next } = this.cheer
    this.hush()
    if (next === this.at) return false
    this.go(next, true)
    return true
  }
  hush() {
    this.cheer = null
    el('menu').querySelector('.cCheer')?.remove()
  }
  // The stop just won: its light comes on, the prize drops in, and a moment later we are on the way to the next one
  celebrate(i) {
    const s = STOPS[i],
      { prefs } = this.host
    this.cheer = { until: this.clock + (calm() ? 1.8 : 3), next: Math.min(here(prefs), STOPS.length - 1) }
    const pic = s.cup
      ? this.face(METALS[trophy(prefs)])
      : s.duel
        ? this.face(this.rider(s))
        : s.final
          ? this.face('gold')
          : ''
    const box = document.createElement('div')
    box.className = 'cCheer'
    box.innerHTML =
      (pic ? '<img src="' + pic + '" alt="">' : globe(s.course)) +
      '<h2>' +
      (s.duel ? s.driver.name + ' beaten' : s.name + ' cleared') +
      '</h2><p>' +
      prize(s) +
      '</p>'
    el('menu').querySelector('.career').append(box)
    el('menu').querySelectorAll('.cRail button')[i]?.classList.add('pop')
    this.host.sound(s.cup ? 'cup' : 'win')
  }
  go(i, quiet) {
    i = Math.max(0, Math.min(STOPS.length - 1, i))
    if (i === this.at) return
    if (!quiet) {
      this.hush()
      this.host.sound('select')
    }
    this.at = i
    this.voyage.fly(i)
    this.fill(true)
  }
  draw() {
    const { touch } = this.host
    this.host.screen(
      'career',
      '<section class="career"><div class="cPane"></div><div class="cRail"><div class="cBar"><i></i></div>' +
        STOPS.map(
          (s, i) =>
            '<button data-cmd="career-' + i + '" aria-label="Stop ' + (i + 1) + ', ' + s.name + '"></button>'
        ).join('') +
        '</div><div class="cSum"></div>' +
        '<button class="cArrow l" data-cmd="career-prev" aria-label="Previous stop">' +
        icon('left') +
        '</button><button class="cArrow r" data-cmd="career-next" aria-label="Next stop">' +
        icon('right') +
        '</button>' +
        '<div class="footer"><button data-cmd="career-back">' +
        (touch ? icon('back') : key('Esc')) +
        ' Back</button><button class="keys" data-cmd="career-next">' +
        key(icon('left')) +
        key(icon('right')) +
        ' Stop</button><button class="keys" data-cmd="harder">' +
        key(icon('up')) +
        key(icon('down')) +
        ' Difficulty</button></div></section>'
    )
    this.fill(false)
    // The three faces take a moment to model, so they follow one a frame
    const wait = STOPS.filter((s) => s.duel),
      later = () => {
        const s = this.on && wait.shift()
        if (s) {
          this.face(this.rider(s))
          this.rail()
          requestAnimationFrame(later)
        }
      }
    requestAnimationFrame(later)
  }
  rail() {
    const { prefs } = this.host,
      state = this.states(),
      n = state.indexOf(1),
      row = el('menu').querySelectorAll('.cRail button')
    if (!row.length) return
    STOPS.forEach((s, i) => {
      const b = row[i],
        p = s.cup ? trophy(prefs) : 0,
        f = s.duel && faces.get(this.rider(s))
      b.className =
        ['shut', 'next', 'done'][state[i]] +
        (i === this.at ? ' on' : '') +
        (b.classList.contains('pop') ? ' pop' : '')
      b.innerHTML = s.cup
        ? p
          ? '<img class="pot_" src="' + this.face(METALS[p]) + '" alt="">'
          : icon('cup')
        : s.duel
          ? f
            ? '<img src="' + f + '" alt="">'
            : icon('flag')
          : globe(s.course)
    })
    el('menu').querySelector('.cBar i').style.width = (n < 0 ? 100 : (n / (STOPS.length - 1)) * 100) + '%'
  }
  fill(swap) {
    const root = el('menu').querySelector('.career'),
      { prefs } = this.host,
      i = this.at,
      s = STOPS[i],
      states = this.states(),
      done = states[i] === 2,
      q = complete(prefs)
    if (!root) return
    const best = s.cup && prefs.cups?.[prefs.level],
      kart = s.duel && KARTS[this.rider(s)]
    const card = s.cup
      ? '<div class="cLegs">' +
        s.cup.courses
          .map(
            (id) => '<div>' + globe(id) + title(id) + (won(prefs, id) ? coin(won(prefs, id)) : '') + '</div>'
          )
          .join('') +
        '</div>'
      : s.duel
        ? '<div class="cFace" style="--team:' +
          kart.color +
          '"><img src="' +
          this.face(this.rider(s)) +
          '" alt=""></div><div class="cWho" style="--team:' +
          kart.color +
          '"><span class="cTag">' +
          kart.num +
          ' ' +
          kart.name +
          '</span><b>' +
          title(s.course) +
          '</b><span>Just the two of you. ' +
          span(s) +
          '</span></div>'
        : '<div class="cMap">' +
          sketch(s.course) +
          '</div><div class="cWho" style="--team:#ffbd23"><span class="cTag">' +
          (s.final ? 'The final' : 'Circuit') +
          '</span><b>' +
          (s.final ? span(s) : sub(s.course)) +
          '</b><span>' +
          (s.final ? 'All five rivals' : span(s) + ', all five rivals') +
          '</span></div>'
    const goal = s.duel ? 'Beat ' + s.driver.name : s.final ? 'Win the race' : 'Finish in the top three'
    root.querySelector('.cPane').innerHTML =
      '<div class="head">' +
      (s.duel ? 'Duel' : s.final ? 'Final' : 'Career') +
      ' • Stop ' +
      (i + 1) +
      ' of ' +
      STOPS.length +
      '</div><h1' +
      (s.name.length > 13 ? ' class="long"' : '') +
      '>' +
      s.name +
      '</h1><p class="cLine">' +
      s.line +
      '</p><div class="cCard">' +
      card +
      '</div>' +
      '<div class="cGoal"><small>' +
      (done ? 'Cleared' : 'To go on') +
      '</small><span class="' +
      (done ? 'got' : '') +
      '">' +
      (done ? icon('flag') : '') +
      goal +
      (best ? ' • best ' + place(best) : '') +
      '</span></div>' +
      '<div class="cGoal prize"><small>Prize</small><span class="' +
      (done ? 'got' : '') +
      '">' +
      prize(s) +
      '</span></div>' +
      this.host.difficulty() +
      '<div class="cActs"><button data-cmd="career-go" class="action on' +
      (states[i] ? '' : ' shut') +
      '"><span>' +
      icon(s.cup ? 'cup' : 'flag') +
      (states[i] ? (done ? 'Race again' : 'Choose kart') : 'Win stop ' + (states.indexOf(1) + 1) + ' first') +
      '</span></button>' +
      (s.final && done
        ? '<button data-cmd="career-film" class="action"><span>' + icon('play') + 'Ending</span></button>'
        : '') +
      '</div>'
    root.querySelector('.cSum').innerHTML =
      '<b>' +
      q.all +
      '<small>%</small></b><div>' +
      [
        ['Career', q.career],
        ['Cup', q.cup],
        ['Medals', q.medals],
      ]
        .map(([n, k]) => '<p>' + n + '<i style="--k:' + k + '%"></i></p>')
        .join('') +
      '</div>'
    this.rail()
    if (swap) {
      root.classList.remove('swap')
      void root.offsetWidth
      root.classList.add('swap')
    }
  }
  start() {
    const { host } = this,
      { prefs } = host,
      i = this.at,
      s = STOPS[i],
      states = this.states()
    if (this.cheer && this.onward()) return // still cheering: this press only means "on", not the same stop again
    if (!states[i]) return this.go(states.indexOf(1))
    const first = states[i] === 1,
      back = () => {
        this.replay = !first
        this.open()
      }
    this.close()
    host.sound('start')
    host.garage(
      s.duel ? 'Duel with ' + s.driver.name : s.name,
      back,
      () =>
        host.play({
          ...(s.cup ? { cup: s.cup } : { id: s.course }),
          rivals: s.duel ? [s.rival] : 5,
          head: 'Career • Stop ' + (i + 1) + ' • ' + s.name,
          need: s.need,
          leave: back,
          done: (result) => {
            settle(prefs, i, result)
            host.save()
            if (s.final && result?.won) return this.film(result)
            if (first && passed(prefs, i)) this.open(i)
            else back()
          },
        }),
      s.cup ? s.cup.courses[0] : s.course
    )
  }
  film() {
    this.close()
    this.host.view.won = true
    this.reel = new Ending(this.host, () => {
      this.reel = null
      this.after = document.querySelector('.reel .logo')?.getBoundingClientRect() ?? 1
      this.host.home('career', true)
    })
  }
  // Called when the title is written. Right after the film it comes up slowly over the film's last picture
  home(root) {
    const { view, prefs } = this.host,
      was = this.after
    this.after = null
    if (!finished(prefs)) return
    gild(root)
    if (was) {
      root.classList.add('after')
      const logo = root.querySelector('.logo'),
        y = was.top - logo.getBoundingClientRect().top
      if (y && !calm())
        logo.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], {
          duration: 1100,
          easing: 'cubic-bezier(.3,0,.2,1)',
        })
    } else
      view.cars[0]?.paint(
        mix(
          player(),
          liveries(player()).findIndex((x) => x.id === 'final'),
          worn(prefs, player())[1]
        )
      )
  }
  command(k) {
    if (!this.on || !k) return false
    if (k === 'harder' || k === 'easier') {
      const { prefs } = this.host
      prefs.level = (prefs.level + (k === 'harder' ? 1 : 3)) % 4
      this.host.save()
      this.host.sound('select')
      this.fill()
      return true
    }
    if (!k.startsWith('career-')) return false
    k = k.slice(7)
    if (k === 'back') {
      this.close()
      this.host.sound('select')
      this.host.home('career')
    } else if (k === 'go') this.start()
    else if (k === 'film') this.film()
    else this.go(k === 'next' ? this.at + 1 : k === 'prev' ? this.at - 1 : +k)
    return true
  }
  press(code) {
    if (this.reel) {
      this.reel.skip()
      return true
    }
    if (!this.on) return false
    if (code === 'Escape' || code === 'KeyP') return this.command('career-back')
    if (code === 'Enter' || code === 'Space') this.start()
    else if (code === 'ArrowRight' || code === 'KeyD') this.go(this.at + 1)
    else if (code === 'ArrowLeft' || code === 'KeyA') this.go(this.at - 1)
    else if (code === 'ArrowUp' || code === 'KeyW') this.command('harder')
    else if (code === 'ArrowDown' || code === 'KeyS') this.command('easier')
    else if (code === 'Tab' && STOPS[this.at].final && finished(this.host.prefs)) this.film()
    return true
  }
}
