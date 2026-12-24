// What is under the wheels, and what they throw up there. The numbers of every cloud and drop are in tread-dust.js
//   const t=new Tread(view,c,race)     as soon as the effects stand
//   t.under(k)      kart k, once a tick, before its wheels: his ground is now the ground of all effects. null: the ground of the moon, nothing changes there
//   t.front(n,x,h,z,vx,vz,a,w)   a front wheel that washes out, w 0..1.   t.rear(k,n,i,x,h,z,a,skid,back)  a rear wheel (i -1 left, 1 right), every tick
//   t.mark(on)      how black the mark of a tyre gets here
//   t.rest()        after the last kart: hits, landings, jets and power-ups go by the ground of the player
// The author of a map says what lies where: tread:(c,s,side,x,z)=>name in the data of his course. Names: asphalt concrete glass planks, steel, grass, dirt, gravel, water.
// Without it steel is found by what the course knows anyway: ramps, bridges with a deck, grates, the way over the lava lake, and the floors the ear knows (ground.js)
import { Ground } from './ground.js'
import { pressure } from './hull.js'
import { day } from './juniper-day.js'
const rained = (race, o, c) => day(race.time, o, race.laps).wet // how wet the open road of the town is, 0..1
const lawn = (c, s) => c.road.half(s) // metres from the middle of the road to the grass, where the map itself does not say what lies there
const { abs, min, max, round } = Math,
  near = (d, l) => d - l * round(d / l)
const ear = new Ground({}),
  HEARD = {
    deck: 'steel',
    grate: 'steel',
    rail: 'steel',
    net: 'steel',
    lawn: 'grass',
    ford: 'water',
    gravel: 'gravel',
  }
const HARD = { asphalt: 1, concrete: 1, glass: 1, planks: 1 },
  RAMP = [7, 3.1] // metres a launch ramp is long, and half its width
const RIBS = [-0.45, 0, 0.45] // rad: where the grooves of a tyre throw their arcs, beside the way it slides
// Metres a wet tyre needs to get dry again, by what it rolls on
const DRY = { asphalt: 55, concrete: 45, glass: 70, planks: 35, gravel: 25, dirt: 30, grass: 18, steel: 95 }
const FOUL = [851, 113],
  CHALK = 0.34 // home plate, as in juniper-floor.js: the foul lines run from it along x and z. And how far inside the edge of a mown way its white line lies (juniper-ways.js)
export const ground_juniper_v1_is_here = true // view.js asks for this name. Should another tread.js take the place of this one, the build stops and names it
export class Tread {
  constructor(view, c, race) {
    this.c = c
    this.race = race
    this.town = c.data.place === 'juniper'
    this.sky = {}
    this.wet = this.rib = 0
    this.here = { name: null, wet: 0, open: false, damp: 0, down: false, roof: false, way: null, u: 0 }
    this.soak = new Map()
    this.last = new Float32Array(32)
    const fx = (this.fx = view.effects),
      g = fx.gravity
    if (!this.town) return
    fx.moon = 'Juniper'
    fx.gravity = g
    fx.town()
  }
  way(k) {
    return k.side > 500 ? this.c.road.routes?.strip(k.side) : null
  }
  floor(k) {
    const c = this.c,
      { s, side } = k,
      r = this.way(k)
    if (k.leap) return 'steel' // the way over Io's lake
    if (!r)
      for (const j of c.jumps) {
        const d = near(s - j.s, c.len)
        if (d >= -RAMP[0] && d <= 0.5 && abs(side - j.x) < RAMP[1]) return 'steel'
      }
    // A lap is one turn of the ring, and x grows by it. What lies at a place is asked as on the first lap, with s and x of it, so that a map that takes the laps off itself finds none left
    const q = r && c.turn ? s - c.len * Math.floor(s / c.len) : s,
      said = c.data.tread?.(
        c,
        q,
        side,
        r && c.turn ? k.x - c.turn * round((k.x - c.at(q).x) / c.turn) : k.x,
        k.z
      )
    if (said) return said
    if (r) {
      const u = r.metre(s),
        name = HEARD[ear.at(c, k, this.race.time, { r, u })]
      return name === 'steel' || this.town ? (name ?? 'asphalt') : null
    }
    if (
      (c.road.kind(s, -1) === 'deck' && c.road.kind(s, 1) === 'deck') ||
      c.data.grates?.some(([q, h]) => abs(near(s - q, c.len)) < h)
    )
      return 'steel'
    return this.town ? (abs(side) > lawn(c, s) ? 'grass' : 'asphalt') : null
  }
  under(k) {
    const o = this.here,
      n = (o.name = k === this.race.player || k.air < 0.1 ? this.floor(k) : null)
    if (!n) {
      this.fx.on(null)
      return null
    }
    o.open = !this.town
    o.wet = 0
    o.roof = false
    o.way = null
    o.down = k.air < 0.1
    o.damp = this.soak.get(k) ?? 0
    if (this.town) {
      const r = (o.way = this.way(k))
      if (r) {
        const u = (o.u = r.metre(k.s))
        o.open = pressure(r, u) < 0.5
        o.roof = r.roofed(u)
        if (!o.open && !o.roof) o.wet = this.wet
      } else o.wet = this.wet
    }
    this.fx.on(
      n === 'steel'
        ? 'steel'
        : n === 'grass'
          ? 'lawn'
          : n === 'dirt' && o.way?.id === 'garage'
            ? 'clay'
            : HARD[n]
              ? o.wet > 0.5
                ? 'soaked'
                : 'street'
              : n
    )
    return this
  }
  // How strong a slide is drawn: as strong as the dust it takes the place of
  slide(x, h, z, vx, vz, a, w, fan = 0, level = 1, far = false) {
    // far: one groove a tick is enough for the wheel of a rival
    const fx = this.fx,
      { name, wet } = this.here
    if (name === 'steel') fx.emit('scrape', x, h + 0.06, z, vx, 0, vz, w, 1, h, a)
    else if (HARD[name]) {
      if (wet < 1) fx.emit('smoke', x, h + 0.1, z, vx, 0, vz, w * (1 - wet), 1, h, a)
      if (fan && wet > 0)
        for (const r of far ? [RIBS[(this.rib = (this.rib + 1) % 3)]] : RIBS)
          fx.emit(fan, x, h + 0.05, z, vx, 0, vz, w * wet, level, h, a + r)
      else if (wet > 0) fx.emit('spray', x, h + 0.07, z, vx, 0, vz, w * wet, 1, h, a)
    } else this.loose(x, h, z, vx, vz, a, w)
  }
  // A tyre is as wet as what it rolls through, and dries on what comes after
  dry(k) {
    const o = this.here,
      d = o.damp,
      w = o.name === 'water' ? 1 : o.wet
    if (o.down) this.soak.set(k, (o.damp = w >= d ? w : max(w, d - k.speed / 60 / DRY[o.name])))
  }
  // Does this wheel run over a white line? 1: across a foul line of the ball field, .35: along the edge of a mown way, 0: no
  chalk(k, n, i, x, z) {
    const { way: r, u, name } = this.here,
      j = n * 2 + (i + 1) / 2
    if (r?.id !== 'garage') {
      this.last[j] = 0
      return 0
    }
    const a = x - this.c.turn * round((x - FOUL[0]) / this.c.turn) - FOUL[0],
      was = this.last[j]
    this.last[j] = a
    if (was * a < 0 && abs(was - a) < 2 && z < FOUL[1] - 2.2) return 1
    const q = k.side - 1000 * round(k.side / 1000) + 1.29 * i
    return (name === 'grass' || name === 'dirt') && abs(abs(q) - r.wide(u, q < 0 ? -1 : 1) + CHALK) < 0.24
      ? 0.35
      : 0
  }
  loose(x, h, z, vx, vz, a, w) {
    const fx = this.fx,
      { name } = this.here,
      wet = max(this.here.wet, this.here.damp)
    if (name === 'dirt' && wet > 0) {
      fx.emit('clods', x, h + 0.09, z, vx, 0, vz, w * wet, 1, h, a)
      w *= 1 - 0.85 * wet
    }
    if (name === 'gravel' && wet < 1) fx.emit('powder', x, h + 0.1, z, vx, 0, vz, w * (1 - wet), 1, h, a)
    fx.emit(
      name === 'grass' ? 'turf' : name === 'water' ? 'splash' : name === 'gravel' ? 'stones' : 'dust',
      x,
      h + 0.09,
      z,
      vx,
      0,
      vz,
      w,
      2,
      h,
      a
    )
  }
  front(n, x, h, z, vx, vz, a, w) {
    this.slide(x, h, z, vx, vz, a, (n ? 0.5 : 2.6) * w)
  }
  rear(k, n, i, x, h, z, a, skid, back) {
    if (i < 0) this.dry(k)
    const { name, wet, damp, open, roof } = this.here
    a -= (name === 'water' ? 1.15 : 0.6) * i // behind him and outwards. Water is pressed out to the side
    const { vx, vz, speed } = k,
      far = n ? 0.35 : 1
    if (k.air >= 0.1 || speed <= 12) return
    const line = this.town ? this.chalk(k, n, i, x, z) : 0
    if (line)
      this.fx.emit(
        'chalk',
        x,
        h + 0.08,
        z,
        vx,
        0,
        vz,
        (line === 1 ? 7 : line) * far * (1 - 0.6 * wet),
        1,
        h,
        a
      )
    // Wet tyres shed what they carry. Out in space it is ice before it has left them: it glitters and flies on in an arc
    if (damp > wet + 0.1 && name !== 'water')
      this.fx.emit(
        open ? 'frost' : 'shed',
        x,
        h + 0.07,
        z,
        vx,
        0,
        vz,
        (open ? 0.55 : 0.16) * far * (damp - wet) * min(1.4, speed / 38),
        1,
        h,
        a
      )
    if (name === 'steel' || HARD[name]) {
      if (roof && name === 'concrete') this.fx.emit('floor', x, h + 0.07, z, vx, 0, vz, 0.3 * far, 1, h, a) // nobody sweeps a garage
      if (skid || back > 0.2) {
        // the outer wheel carries the kart: on a wet road it throws a fan, the inner one less than before
        const outer = skid && i * k.drift < 0
        this.slide(
          x,
          h,
          z,
          vx,
          vz,
          a,
          (skid ? (outer ? 1.08 : 1.08 - 0.5 * wet) : 1.6) * far,
          outer && (k.boost > 0 ? 'fanlit' : 'fan'),
          k.charge > 0.94 ? 3 : k.charge > 0.56 ? 2 : 1,
          n > 0
        )
      } else if (name === 'steel' ? 0 : wet > 0)
        this.fx.emit('spray', x, h + 0.07, z, vx, 0, vz, 0.22 * far * wet * min(1.4, speed / 38), 1, h, a) // a wet road is thrown up by every wheel that rolls
    } else
      this.loose(
        x,
        h,
        z,
        vx,
        vz,
        a,
        (name === 'dirt'
          ? skid
            ? 0.8
            : back > 0.2
              ? 1.2
              : 0.21
          : skid || back > 0.2
            ? 1.73
            : name === 'water'
              ? 1
              : name === 'gravel'
                ? 0.8
                : 0.42) * far
      )
  }
  // Rubber stays on what is hard and dry. On a grate there is nothing it could stay on, in the water neither. White gravel is only pushed aside, and only by a slide. And a wet tyre leaves its track where the ground is dry
  mark(on) {
    const { name, wet, open, damp, down } = this.here
    if (!down || name === 'water' || (name === 'steel' && this.town && open)) return 0
    const trace =
      name === 'grass' || name === 'steel' || name === 'gravel' || damp <= wet + 0.05 ? 0 : 0.4 * (damp - wet)
    return on ? max(trace, name === 'gravel' ? 0.35 : HARD[name] ? 1 - 0.75 * wet : 1) : trace
  }
  rest() {
    if (this.town) this.wet = rained(this.race, this.sky, this.c)
    this.under(this.race.player)
  }
}
