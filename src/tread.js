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
// How wet the road of the town is, 0..1: it rains there in the last lap. As in wonders-juniper.js and juniper-light.js
const rained = (race, o, c) => {
  const n = c.data.laps ?? 3
  if (race.player.lap < n || race.times.length < n - 1) return 0
  let t = race.time
  for (let i = 0; i < n - 1; i++) t -= race.times[i]
  t = max(0, min(1, (t / 34 - 0.33) / 0.23))
  return t * t * (3 - 2 * t)
}
const lawn = () => 12.15 // metres from the middle of the road to the grass: between them lies the pavement (juniper-ground.js)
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
export class Tread {
  constructor(view, c, race) {
    this.c = c
    this.race = race
    this.town = c.data.place === 'juniper'
    this.sky = {}
    this.wet = this.rib = 0
    this.here = { name: null, wet: 0, open: false }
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
    const said = c.data.tread?.(c, s, side, k.x, k.z)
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
    if (this.town) {
      const r = this.way(k)
      if (r) {
        const u = r.metre(k.s)
        o.open = pressure(r, u) < 0.5
        if (!o.open && !r.roofed(u)) o.wet = this.wet
      } else o.wet = this.wet
    }
    this.fx.on(
      n === 'steel' ? 'steel' : n === 'grass' ? 'lawn' : HARD[n] ? (o.wet > 0.5 ? 'soaked' : 'street') : n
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
  loose(x, h, z, vx, vz, a, w) {
    const fx = this.fx,
      { name, wet } = this.here
    if (name === 'dirt' && wet > 0) {
      fx.emit('clods', x, h + 0.09, z, vx, 0, vz, w * wet, 1, h, a)
      w *= 1 - 0.6 * wet
    }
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
    const { name, wet } = this.here
    a -= (name === 'water' ? 1.15 : 0.6) * i // behind him and outwards. Water is pressed out to the side
    const { vx, vz, speed } = k,
      far = n ? 0.35 : 1
    if (k.air >= 0.1 || speed <= 12) return
    if (name === 'steel' || HARD[name]) {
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
              : 0.42) * far
      )
  }
  // Rubber stays on what is hard and dry. On a grate there is nothing it could stay on, in the water neither
  mark(on) {
    const { name, wet, open } = this.here
    return !on || name === 'water' || (name === 'steel' && this.town && open)
      ? 0
      : HARD[name]
        ? 1 - 0.75 * wet
        : 1
  }
  rest() {
    if (this.town) this.wet = rained(this.race, this.sky, this.c)
    this.under(this.race.player)
  }
}
