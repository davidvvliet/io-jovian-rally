// The Grand Prix: the five maps in a row, one trophy for each difficulty.
//   CUP                           {name, courses}
//   recordCup(prefs,level,place)  keeps the better place. trophy(prefs): the best at any difficulty, 3 gold, 2 silver, 1 bronze
//   cupScreen(prefs,{levels,kit,action,back})   the menu page
// Places lie in prefs.cups[level].
import { title, sub, COURSES } from './course.js'
import { icon, place } from './ui.js'
import { coin, won, medalStyle } from './medals.js'
import { globe } from './globes.js'
export const CUP = { name: 'Galilean Cup', courses: COURSES }
export const recordCup = (prefs, level, at) =>
  ((prefs.cups ??= {})[level] = Math.min(at, prefs.cups[level] || 6))
const metal = (at) => Math.max(0, 4 - (at || 9))
export const trophy = (prefs) => Math.max(...[0, 1, 2, 3].map((l) => metal(prefs.cups?.[l])))
let styled
export function cupScreen(prefs, { levels, kit, action, back }) {
  medalStyle()
  if (!styled) {
    styled = document.head.appendChild(document.createElement('style'))
    styled.textContent = `
.cups{top:46.5%}.shelf{display:grid;gap:.6rem;margin:1.6rem 0 1.1rem}
.shelf button{display:flex;align-items:center;gap:1.3rem;padding:.5rem 1.6rem;min-height:4.9rem;font:1.9rem Rally;letter-spacing:.03em;text-transform:uppercase;text-align:left;transform:skewX(-9deg);border:.14rem solid #96aadd45;border-radius:.41rem;background:linear-gradient(90deg,#2b3a5bcc,#16203ad0);color:#dfe8f7}
.shelf button.on{color:#171629;border-color:#fff3a6;background:linear-gradient(#fff38b,#ffce36 49%,#ffb115 50%,#ff9b08)}
.shelf em{margin-left:auto;font-style:normal;font-size:1.45rem;opacity:.85}
.pot{width:3.1rem;height:3.1rem;flex:none;color:#51607f;display:grid}.pot svg{width:100%;height:100%}
.pot.p3{color:#ffc52e;filter:drop-shadow(0 0 .5rem #ffb31399)}.pot.p2{color:#dfe8f2}.pot.p1{color:#e39860}
.shelf .on .pot{filter:none;color:#1716295c}.shelf .on .pot.p1,.shelf .on .pot.p2,.shelf .on .pot.p3{color:#171629}
.cups .switch{width:100%;margin-bottom:1.3rem}
.legs{position:absolute;right:4%;bottom:7%;display:grid;grid-template-columns:repeat(4,1fr) 1.21fr;gap:1.1%;width:min(63.2rem,96% - 51rem);container-type:inline-size;text-align:center;text-shadow:0 .2rem .5rem #000}
.legs div{display:grid;justify-items:center;align-content:start;white-space:nowrap;font:2.53cqw Rally;text-transform:uppercase}.legs .globe{width:15.5cqw;height:15.5cqw;margin-bottom:.9rem;filter:drop-shadow(0 .4rem 1rem #000b)}
.legs small{font:1.25rem Text;letter-spacing:.06em;text-transform:none;color:#c6d3ea;margin:.25rem 0 .6rem}
.legs .coin{width:2.1rem;height:2.1rem}@container(max-width:52rem){.legs small{height:0;overflow:hidden;margin:.1rem}}
.cupNote{color:#c6d3ea;font-size:1.5rem;line-height:1.35;margin:.5rem 0 .4rem;min-height:2.1rem}
@media(max-aspect-ratio:1.15){.legs{right:auto;left:10%;width:80%;bottom:auto;top:9%;grid-template-columns:repeat(5,1fr);gap:.4rem}.legs div{font-size:1.3rem;white-space:normal}.legs .globe{width:8rem;height:8rem}.legs small,.legs .coin{display:none}}
@media(max-height:520px) and (orientation:landscape){.shelf{gap:.4rem;margin:.8rem 0 .7rem}.shelf button{min-height:4.6rem;padding:.35rem 1.4rem}.cupNote{display:none}.cups .switch{margin-bottom:.8rem}}`
  }
  return (
    '<section class="courses cups"><div class="head">Grand Prix</div><h1>' +
    CUP.name +
    '</h1><p class="cupNote">Four moons and one small town, three laps each, points for every finish.</p><div class="shelf">' +
    levels
      .map((name, i) => {
        const at = prefs.cups?.[i]
        return (
          '<button data-cmd="level' +
          i +
          '" class="' +
          (i === prefs.level ? 'on' : '') +
          '"><span class="pot p' +
          metal(at) +
          '">' +
          icon('cup') +
          '</span>' +
          name +
          '<em>' +
          (at ? place(at) : '') +
          '</em></button>'
        )
      })
      .join('') +
    '</div>' +
    kit +
    '<div class="menuList">' +
    action +
    '</div></section>' +
    '<div class="legs">' +
    CUP.courses
      .map(
        (id) =>
          '<div>' + globe(id) + title(id) + '<small>' + sub(id) + '</small>' + coin(won(prefs, id)) + '</div>'
      )
      .join('') +
    '</div><div class="footer">' +
    back +
    '</div>'
  )
}
