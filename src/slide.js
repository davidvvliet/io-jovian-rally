// The slide: easy to throw a kart into, hard to do well. One set of numbers for the player and the rivals.
//
//   press drift and steer   the kart hops, its nose snaps round and it slides, on every level, from the same tick on
//   the wheel               into the bend: tight. Straight: wide. Against it: nearly straight on, but it never turns the other way
//   hold it                 the sparks change colour three times. Letting go pays, more with each colour
//   let go at the change    a perfect release kicks harder, see moves.js
//   steer over              when the road swings the other way, the slide swaps sides by itself, key still down
//   flick it over           from one slide into the next: the boost goes on burning and the next slide starts part-charged
// Fields of a kart:  drift -1, 0, 1     charge     stage 0..3, colour reached     next 0..1, how far to the next one     slid s since it began, 9 when there is none
import { clamp } from './mesh.js'
export const SLIDE = {
  swap: 0.25,
  soon: 0.3, // s a slide lasts before it may swap sides, and how far ahead the road must bend the other way for it
  from: 9,
  least: 0.2, // m/s it takes. s: a mere tap flicks the kart round for this long
  turn: [0.1, 0.84, 1.42], // side force it goes round with, as a share of what a gripped kart has: wheel against, straight, into the bend
  most: 2.1, // rad/s
  bite: [0.4, 14], // how far it is braced at once, and how fast the rest comes, 1/s
  nose: [0.3, 0.13], // rad the body stands across: wheel straight, and what the wheel adds
  snap: 0.12,
  quick: 14,
  calm: 10, // s in which the nose comes round quickly, 1/s then and later
  hop: 1.5, // m/s the springs throw the body up with
  at: [0.56, 0.94, 1.5], // charge at which the colour changes
  pay: [0.4, 0.9, 1.5], // s of boost
  name: ['Drift boost', 'Super drift', 'Perijove drift'],
  rate: [0.5, 0.32], // charge per s in a bend: always, and what the wheel into the bend adds
  arc: [0.03, 0.085], // rad of bend over 12 m from which it charges, and how much more until it does so fully
  most2: 1.65,
  wait: 0.8,
  early: 0.15, // the most charge. s a slide may wait for its bend, and what it still charges after that
  knock: 0.3, // a hit on the rail up to this strength costs charge, a harder one ends the slide
}
export const stage = (c) => (c >= SLIDE.at[2] ? 3 : c >= SLIDE.at[1] ? 2 : c >= SLIDE.at[0] ? 1 : 0)
export const next = (c) => {
  const n = stage(c)
  return n > 2 ? 1 : clamp((c - (n ? SLIDE.at[n - 1] : 0)) / (SLIDE.at[n] - (n ? SLIDE.at[n - 1] : 0)))
}
// Share of the grip for a wheel at x: -1 against the slide, 1 into it
export const bend = (x) =>
  SLIDE.turn[1] + x * (x > 0 ? SLIDE.turn[2] - SLIDE.turn[1] : SLIDE.turn[1] - SLIDE.turn[0])

// Boosts burn longer the more daring somebody drives: the next one does not cut the last one short, what is left of it goes on top
export const BOOST = { keep: 0.85, most: 3.4, top: 51, strip: 0.45, gate: 0.6 } // share of what is left that counts, s at most, m/s. s from a launch strip and from a gate
export const burn = (left, time) => Math.min(BOOST.most, left * BOOST.keep + time)
