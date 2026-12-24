// Juniper Heights, what the town does at which second of the race. The town makes its own weather, by its own clock: first a dry afternoon, then the shower, then the lamps.
// Only the race clock decides, never a driver's lap: everybody in a race, a replay and a film see the same drop at the same moment.
//   day(t,out,laps)     t: race.time. out: hour 0 afternoon, .5 sundown, 1 night | rain 0..1 | wet 0..1 | flood 0..1 how far the creek has risen | door 0..1 how far the round door is open | flow: seconds the water has run, more of them the higher it stands
//             gloom 0..1 how much light the clouds take away: the lamps of the town come on by it, by day too
// The quickest lap is 50 s, the slowest about 66. So: a dry first lap, the shower where the second begins, a full brown creek in low sun, and every lamp is lit when the first of them starts the last lap
const { min, max } = Math,
  ease = (a, b, v) => {
    v = max(0, min(1, (v - a) / (b - a)))
    return v * v * (3 - 2 * v)
  }
export const LAP = 50,
  DAY = { rain: [41, 48, 63, 73], wet: [43, 56], flood: [48, 74], dusk: [74, 97] }
const FASTER = 2.2
export function day(t, out = {}, laps = 3) {
  out.door = ease(1.6, 6.2, t) // the round door turns open while they come down the avenue; the first of them is there after nine seconds
  t += (3 - laps) * LAP // a short race ends in the same evening
  const [a, b] = DAY.flood,
    k = max(0, min(1, (t - a) / (b - a)))
  out.hour = max(0, min(1, (t - DAY.dusk[0]) / (DAY.dusk[1] - DAY.dusk[0])))
  out.rain = ease(DAY.rain[0], DAY.rain[1], t) * (1 - ease(DAY.rain[2], DAY.rain[3], t))
  out.gloom = out.rain
  out.wet = ease(...DAY.wet, t)
  out.flood = k * k * (3 - 2 * k)
  out.flow = FASTER * ((b - a) * k * k * k * (1 - k / 2) + max(0, t - b)) // the integral of flood
  return out
}
