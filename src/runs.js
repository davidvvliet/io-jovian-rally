// Numbers of the bonus runs that got a second lane. They spread into their entries in course.js.
//   road.fork.rub(s,d,t,rival)   how loose the ground is d metres off the middle of the second lane, 0..1
const step = (a, b, x) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

// Under the Ice. The wide road goes round the great smoker. The second lane runs under a fallen shelf of ice, 45 m shorter: one clean
// groove down its middle with a boost strip on it, slush on both sides. Whoever stays in the groove gains half a second, whoever wanders
// is level. The rival knows the lane: slush does not hold him, and when he plans his line (no time given) it is not there.
// from, to and pull keep the lane away from the point the main bend turns round: there a metre of lane is many metres of s (jumps.mjs).
export const under = {
  place: 'under',
  floor: false,
  view: 46,
  accent: 0x8fc4cc,
  light: {
    sun: [-0.1, 0.98, 0.15],
    key: [1.35, 1.55, 1.62],
    high: [0.04, 0.1, 0.12],
    bounce: [0.1, 0.1, 0.09],
    side: [0.05, 0.08, 0.09],
    zenith: [0.02, 0.06, 0.08],
    line: [0.2, 0.3, 0.32],
    edge: [
      [0.7, 0.95, 1.0],
      [1.3, 0.7, 0.35],
    ],
    eye: [0.1, 0.13, 0.14],
    veil: [0.05, 0.12, 0.14],
    wave: 0,
    shade: 0.6,
  },
  pads: [236, 376, 735, 1075, 1192],
  padSide: [0, -3.5, 24.92, -3, 3],
  road: {
    width: [
      [60, 8.7],
      [560, 8.7],
      [600, 9.4],
      [880, 9.4],
      [920, 8.7],
    ],
    edges: [],
    turns: [],
    fork: {
      from: 595,
      to: 840,
      side: 5,
      pull: 0.34,
      lo: 4.6,
      hi: 5.4,
      flare: [2, 2],
      rub: (s, d, t, rival) => (rival || t === undefined ? 0 : 0.6 * step(1.7, 2.3, Math.abs(d))),
    },
  },
}
