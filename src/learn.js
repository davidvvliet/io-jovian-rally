// What somebody needs who has never driven this: the keys, once, on the screen with the name of the place. Nothing is explained while he drives, the road and the sounds do that.
//   learn=new Learn({prefs,save,controls,touch})   once. An empty save starts on Rookie
//   learn.kit()    power-ups on or off for the next race. On, unless he has switched them off
//   learn.card()   the keys as HTML before the very first race, '' for everybody else
//   learn.end()    at the flag: he has driven, he knows them
// In the save: prefs.learn={known:['keys',…],taken}. taken: how many power-ups he has had, the slot says its key for the first three. Older versions kept more in there, it stays where it is
import { key, icon } from './ui.js'
import { taken } from './slot.js'
const raced = (p) =>
  !!(
    Object.keys(p.records || {}).length ||
    Object.keys(p.medals || {}).length ||
    Object.keys(p.cups || {}).length ||
    p.tally?.races ||
    p.career?.won?.length
  )
const HANDS = [
  ['gas', 'Gas'],
  ['brake', 'Brake'],
  ['left', 'Steer'],
  ['drift', 'Drift'],
  ['hop', 'Hop'],
  ['boost', 'Boost'],
  ['fire', 'Power-up'],
]
export class Learn {
  constructor(host) {
    this.host = host
    const p = host.prefs
    if (!Array.isArray(p.learn?.known)) {
      const old = raced(p)
      p.learn = { known: old ? ['keys'] : [] }
      if (!old && p.level === 1) p.level = 0 // 1 was only ever the standard
    }
    taken.get = () => p.learn.taken || 0
    taken.add = () => {
      p.learn.taken = (p.learn.taken || 0) + 1
      host.save()
    }
  }
  get known() {
    return this.host.prefs.learn.known.includes('keys')
  }
  kit() {
    return this.host.prefs.kit ?? true
  }
  card() {
    if (this.known) return ''
    const c = this.host.controls,
      thumbs = this.host.touch && !c.pad,
      cap = (n) => key(c.hint(n))
    const what = (n) =>
      thumbs
        ? n === 'left'
          ? icon('left') + icon('right')
          : icon(n)
        : n === 'left'
          ? c.pad
            ? key('Stick')
            : cap('left') + cap('right')
          : cap(n)
    return HANDS.filter(([n]) => n !== 'fire' || (this.kit() && !thumbs))
      .map(([n, word]) => '<span>' + what(n) + '</span><b>' + word + '</b>')
      .join('')
  }
  end() {
    if (!this.known) {
      this.host.prefs.learn.known.push('keys')
      this.host.save()
    }
  }
}
