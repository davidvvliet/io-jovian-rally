// Io's score is a four-beat tracker. A row names the harmony and holds
// sixteen steps. Lowercase starts at C4, uppercase at C5. x is Bb, y is G#.
// A dash ties the previous step and a dot cuts it. Each cue transposes the
// whole chart, including the bass and the answering parts, from C / A minor.
import { forge, KitSound } from './kitsound.js'
import { brew, Rush } from './rush.js'
import { tomorrow, undertow } from './themes.js'
const harmony = {
  // Bass, then four keyboard voices
  C: [36, 55, 59, 62, 64],
  F: [41, 57, 60, 64, 67],
  G: [43, 55, 59, 62, 64],
  E: [40, 56, 59, 62, 64],
  B: [46, 53, 57, 60, 62],
  D: [38, 54, 57, 60, 64],
  a: [45, 55, 59, 60, 64],
  e: [40, 55, 59, 62, 64],
  d: [38, 53, 57, 60, 64],
  g: [43, 53, 57, 60, 62],
}
const scale = 'c.d.ef.gyaxbC.D.EF.GYAXB'

// Each group of eight bars is a phrase. Lowercase section names in the
// arrangement bring back a phrase with a new countermelody and drum fills.
const title = {
  bpm: 102,
  key: -3,
  swing: 0,
  order: 'ABab',
  lead: ['pad', 'reed'],
  keys: 'pad',
  kick: 'x... ..x. ...x ....',
  snare: '.... .... x... ....',
  bass: '0--- --7. h--. .7..',
  comp: 'x... .... .... ....',
  A: [
    'a e--- ---- ---- ---g',
    'F a--- ---- ---- ....',
    'C g--- ---- --e- ----',
    'G d--- ---- .... ....',
    'a e--- ---- ---- ---g',
    'F a--- ---- ---- .C--',
    'd C--- a--- ---f --e-',
    'e g--- ---- ---- ....',
  ],
  B: [
    'F e--- ---- a--- --C-',
    'G b--- ---- ---- g---',
    'a e--- --a- ---- g-a-',
    'a C--- ---- ---- ....',
    'F a--- ---- ---g --e-',
    'G d--- ---- ---b --a-',
    'e g--- ---- e--- ----',
    'e b--- ---- .... ....',
  ],
}

// Io • Redline. Four-on-the-floor kick, octave pulses and a saw lead.
const io = {
  bpm: 148,
  key: -2,
  swing: 0,
  order: 'ABCab',
  lead: ['drive', 'reed', 'pad'],
  keys: 'pulse',
  kick: 'x... x... x... x...',
  snare: '.... x... .... x...',
  bass: '.0h0 .0h0 .0h0 .0h0',
  comp: '..x. ..x. ..x. ..x.',
  A: [
    'a a--- --e- --g- a---',
    'a .... ..C- --b- --g-',
    'F a--- --e- --g- a---',
    'G b--- ---- --g- --e-',
    'a a--- --e- --g- a---',
    'a .... ..C- --D- ---E',
    'd F--- --E- --D- C---',
    'E b--- ---- --y- ----',
  ],
  B: [
    'F E--- ---C --a- C-D-',
    'G D--- ---b --g- a-b-',
    'e D--- --E- G--- E-D-',
    'a E--- ---- C--- a-b-',
    'F C--- --a- --C- ---E',
    'G D--- ---- --b- ---D',
    'E b--- y--- e--- y---',
    'E b--- ---- .... ....',
  ],
  C: [
    'a e--- ---- ---- ----',
    'a .... .... .... ....',
    'B f--- ---- ---- ----',
    'B .... .... .... ....',
    'a g--- ---- ---- ----',
    'F a--- ---- ---- ----',
    'E b--- ---- ---- ----',
    'E .... .... .... ....',
  ],
}

// Europa • Glass Current. Broken kicks, high bells and open, long chords.
const europa = {
  bpm: 160,
  key: 0,
  swing: 0.04,
  order: 'ABCab',
  lead: ['glass', 'drive', 'pad'],
  keys: 'pad',
  kick: 'x... ...x ..x. ....',
  snare: '.... x..x .... x..x',
  bass: '0--- ---7 .0-- --h.',
  comp: 'x... .... ..x. ....',
  A: [
    'F .C-- --g- ..a- --e-',
    'F .... .g-a C--- ..E.',
    'e D--- ---- .... b-g-',
    'a ..e- --a- C--- ....',
    'd .a-- --e- ..f- --d-',
    'd .... .f-a C--- ..D.',
    'a E--- ---- .... D-C-',
    'G ..b- --g- d--- ....',
  ],
  B: [
    'C g--- ---- ..d- e---',
    'G ..g- ---- b--- ..D-',
    'd C--- ---- ---a g-a-',
    'F g--- --e- ---- ....',
    'C g--- ---- ..e- g---',
    'G ..b- ---- D--- ..E-',
    'a E--- ---- ---- D-C-',
    'a b-a- ---- ---- ....',
  ],
  C: [
    'B d--f --a- C--- a-f-',
    'F e--g --a- C--- a-g-',
    'd f--a --C- D--- C-a-',
    'a b--C --g- e--- ....',
    'B f--a --C- D--- C-a-',
    'F g--a --C- E--- C-a-',
    'g f-a- C-D- ---- C-a-',
    'G b--- ---- .... ....',
  ],
}

// Ganymede • Parallax. Syncopated bass with a slower, layered lead.
const ganymede = {
  bpm: 133,
  key: 1,
  swing: 0.04,
  order: 'ABCab',
  lead: ['reed', 'drive', 'glass'],
  keys: 'pulse',
  kick: 'x... x... x... x...',
  snare: '.... x... .... x...',
  bass: '0.0h ..7. 0.0h .7h.',
  comp: '..x. .x.. ..x. ..x.',
  A: [
    'd d--- --a- ---- --g-',
    'F e--- f--- ---- ....',
    'a e--- --a- ---- --C-',
    'G b--- g--- ---- ....',
    'd d--- --a- ---- --g-',
    'F e--- f--- ---- ..g-',
    'C e--- --g- ---- --C-',
    'G b--- ---- .... ....',
  ],
  B: [
    'd a--- --D- --C- ---a',
    'F g--- --a- ---- ....',
    'a b--- --C- --E- ---D',
    'G b--- --g- ---- ....',
    'd a--- --D- --C- ---a',
    'F g--- --a- --C- ---D',
    'C E--- --C- --g- ----',
    'G b--- ---- .... ....',
  ],
  C: [
    'a e--- ---a --g- -a--',
    'E b--- ---y --e- ....',
    'a a--- -C-- -b-- a-g-',
    'D a--- ---- --e- -d--',
    'd f--- ---a --e- -f--',
    'G g--- ---b --d- ....',
    'g a--- -C-- -a-- -d--',
    'G g--- ---- .... ....',
  ],
}

// Short-course themes state the hook in the first two bars. The fastest
// sprints finish in about sixteen bars, so the reprise adds a reply part.
const relay = {
  bpm: 153,
  key: 3,
  swing: 0.03,
  order: 'ABab',
  lead: ['reed', 'drive'],
  keys: 'pulse',
  kick: 'x... ..x. x... .x..',
  snare: '.... x... .... x.x.',
  bass: '0-.h ..7. 0-h. .70.',
  comp: '..x. ...x ..x. ..x.',
  A: [
    'd d-f- a--- .g-f .d--',
    'F ..f- a--- C--- ..a-',
    'C g--- .... e-g- ..a-',
    'G b--- a--- g--- ....',
    'd d-f- a--- .g-f .d--',
    'F ..f- a--- C--- ..D-',
    'a E--- --C- ..a- g---',
    'G b--- g--- d--- ....',
  ],
  B: [
    'F a--- --g- --f- a-C-',
    'G D--- .... D-C- ..b-',
    'a C--- ---- ..g- a---',
    'e g--- e--- d--- ....',
    'F f--- --g- --a- C-D-',
    'G D--- .C-- b--- g---',
    'F a--- ---- C--- a---',
    'G g--- d--- .... ....',
  ],
}
const eclipse = {
  bpm: 128,
  key: -4,
  swing: 0.08,
  order: 'ABab',
  lead: ['glass', 'reed'],
  keys: 'pad',
  kick: 'x... ...x .x.. ..x.',
  snare: '.... x... ...x x...',
  bass: '0--. .7-. ..h- .7..',
  comp: 'x... .... .x.. ....',
  A: [
    'a .e-- .a-- ..C- ----',
    'e .b-- .g-- ..e- ----',
    'F .a-- ..C- ..E- --C-',
    'G b--- ---- ..d- ....',
    'a .e-- .a-- ..C- ----',
    'e .b-- .g-- ..D- ----',
    'd .C-- ..a- ..f- --a-',
    'E y--- ---- .... ..e-',
  ],
  B: [
    'F f--- ---- ..a- C---',
    'G g--- ---- ..b- D---',
    'a E--- ---- ---- --C-',
    'e D--- ---- .... ....',
    'd a--- ---- ..f- d---',
    'F C--- ---- ..a- g---',
    'E b--- ---- ..y- --b-',
    'E e--- ---- .... ....',
  ],
}
const apogee = {
  bpm: 166,
  key: 2,
  swing: 0,
  order: 'ABab',
  lead: ['drive', 'glass'],
  keys: 'pulse',
  kick: 'x... .x.. x.x. ..x.',
  snare: '.... x... .... x...',
  bass: '0.7. h.7. 0.7h .7..',
  comp: 'x... ..x. ...x ..x.',
  A: [
    'C C--- g-e- ..C- ..g-',
    'G b--- g-d- .... ..g-',
    'a a--- --C- ..E- --D-',
    'F C--- --a- .... ....',
    'C C--- g-e- ..C- ..g-',
    'G b--- g-d- .... ..g-',
    'F a--- --C- D--- C---',
    'G b--- ---- ..g- ....',
  ],
  B: [
    'a E--- C--- a--- C---',
    'F E--- C--- a--- ....',
    'd D--- --C- ..a- ..f-',
    'G g--- ---- .... ....',
    'a E--- C--- a--- C---',
    'F E--- C--- a--- ....',
    'G D--- --C- b--- g---',
    'G D--- ---- .... ....',
  ],
}

function compile(song) {
  const bars = []
  for (const letter of song.order) {
    const section = letter.toUpperCase()
    const response = section !== letter
    const rows = song[section]
    rows.forEach((line, row) => {
      const [chord, ...groups] = line.split(' ')
      bars.push({
        notes: groups.join(''),
        chord: (song.harmony || harmony)[chord].map((p) => p + song.key),
        lead: song.lead['ABC'.indexOf(section)],
        row,
        response,
        bridge: section === 'C',
        fill: row === rows.length - 1,
      })
    })
  }
  const grid = {}
  for (const key of ['kick', 'snare', 'comp', 'bass']) grid[key] = song[key].replaceAll(' ', '')
  return { ...song, ...grid, bars, step: 15 / song.bpm }
}

const cues = [title, io, europa, ganymede, relay, eclipse, apogee, tomorrow, undertow].map(compile)
// Which of them a course plays: its own, or the one of the moon it lies in
const songs = { 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 8, 6: 6, 118: 7 }

// In garage order. Exhaust follows the crank through each gear. The
// second loop is an intake, gear whine or turbine with its own inertia.
const engines = [
  { motor: 'motor', top: 'turbine', rpm: 1, drop: 0.48, lag: 0.09, body: 1, detail: 1, spool: 0.13 }, // Kestrel
  { motor: 'twin', top: 'cam', rpm: 1.1, drop: 0.42, lag: 0.071, body: 1.08, detail: 0.85, spool: 0.082 }, // Vantage
  { motor: 'boxer', top: 'stack', rpm: 0.84, drop: 0.54, lag: 0.124, body: 1.14, detail: 0.94, spool: 0.103 }, // Drayman
  { motor: 'triple', top: 'gear', rpm: 1.21, drop: 0.58, lag: 0.048, body: 1.12, detail: 0.78, spool: 0.058 }, // Mantis
  { motor: 'rotor', top: 'port', rpm: 0.95, drop: 0.37, lag: 0.067, body: 1.16, detail: 1.1, spool: 0.097 }, // Corsair
  {
    motor: 'induction',
    top: 'fan',
    rpm: 1.02,
    drop: 0.32,
    lag: 0.113,
    body: 1.13,
    detail: 0.98,
    spool: 0.226,
  }, // Halcyon
]

// A small 22 kHz sample bank, baked a few sounds at a time on the title screen.
// Pitched waves have an integral number of cycles so they loop cleanly.
// Percussion and wind use a repeatable noise source.
const tau = 2 * Math.PI,
  sin = Math.sin,
  exp = Math.exp
function bank(ctx, queue) {
  const samples = {}
  let seed = 6079,
    last = 0,
    bass = 0
  function sample(name, duration, fn) {
    if (queue) {
      queue.push(() => {
        try {
          bake(name, duration, fn)
        } catch {}
      })
      return
    }
    bake(name, duration, fn)
  }
  function bake(name, duration, fn) {
    const length = Math.round(duration * 22050)
    const buf = ctx ? ctx.createBuffer(1, length, 22050) : new AudioBuffer({ length, sampleRate: 22050 })
    const data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = fn(i / 22050)
    samples[name] = buf
  }
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  function hiss() {
    const n = noise(),
      diff = (n - last) * 0.5
    last = n
    return diff
  }
  function wave(name, partials, vibrato = 0, chorus = 0) {
    sample(name, 0.5, (t) => {
      const phase = 220 * t * tau + vibrato * sin(tau * 6 * t)
      let value = chorus * sin(tau * 222 * t)
      for (let h = 0; h < partials.length; h++) value += partials[h] * sin((h + 1) * phase)
      return value
    })
  }
  wave('bass', [0.65, 0.36, 0.23, 0.18, 0.13, 0.11, 0.09, 0.07, 0.04])
  wave('reed', [0.45, 0.17, 0.12, 0.11, 0.1, 0.055, 0.08, 0.05, 0.04], 0.03, 0.26)
  wave('drive', [0.43, 0.24, 0.17, 0.13, 0.1, 0.08, 0.08, 0.06, 0.055, 0.05, 0.043, 0.04], 0.03, 0.28)
  wave('pulse', [0.44, 0.24, 0.13, 0.075, 0.05, 0.052, 0.043], 0.02, 0.15)
  wave('brass', [0.51, 0.27, 0.2, 0.13, 0.09, 0.08, 0.04, 0.03], 0.08, 0.16)
  wave('organ', [0.53, 0.34, 0.13, 0.19, 0, 0.06], 0.04, 0.07)
  wave('pad', [0.42, 0.21, 0.13, 0.1, 0.07, 0.055, 0.04, 0.03], 0.04, 0.31)
  wave('mallet', [0.79, 0.08, 0, 0.22, 0, 0.06])
  wave('glass', [0.69, 0.13, 0, 0.05, 0.085, 0, 0.07], 0.05, 0.16)
  wave('beep', [0.79, 0, 0.14, 0, 0.07])
  sample('kick', 0.36, (t) => {
    const p = tau * (51 * t + 0.92 * (1 - exp(-116 * t)))
    return Math.tanh(1.38 * sin(p) + 0.38 * sin(2 * p)) * exp(-11 * t) + 0.15 * hiss() * exp(-245 * t)
  })
  sample(
    'snare',
    0.24,
    (t) =>
      0.44 * sin(tau * (176 * t + 0.4 * (1 - exp(-164 * t)))) * exp(-32 * t) +
      (0.45 * noise() + 0.32 * hiss()) * (exp(-15 * t) + 0.38 * exp(-52 * Math.abs(t - 0.019)))
  )
  sample(
    'tom',
    0.3,
    (t) =>
      0.85 * sin(tau * (118 * t + 0.6 * (1 - exp(-45 * t)))) * exp(-18 * t) + 0.14 * hiss() * exp(-38 * t)
  )
  sample('hat', 0.46, (t) => (hiss() + 0.11 * noise()) * exp(-10 * t))
  sample('motor', 0.5, (t) => {
    const p = tau * 46 * t
    return Math.tanh(
      1.5 * sin(p) +
        0.68 * sin(2 * p) +
        0.22 * sin(3 * p) +
        0.41 * sin(4 * p) +
        0.12 * sin(11 * p) +
        0.09 * noise()
    )
  })
  sample('turbine', 0.5, (t) => {
    const p = tau * 42 * t + 0.08 * sin(tau * 16 * t)
    return 0.48 * sin(2 * p) + 0.27 * sin(3 * p) + 0.16 * sin(7 * p) + 0.08 * sin(13 * p) + 0.05 * sin(21 * p)
  })
  sample('air', 1, (t) => {
    bass += (noise() - bass) * 0.16
    return bass * 0.89 + hiss() * 0.11
  })
  // Five exhaust rhythms. All partials and sidebands complete
  // whole cycles over the half-second loop, even with the firing wobble.
  sample('twin', 0.5, (t) => {
    const p = tau * 50 * t + 0.1 * sin(tau * 14 * t)
    return Math.tanh(
      0.82 * sin(p) + 0.52 * sin(2 * p) + 0.36 * sin(4 * p) + 0.23 * sin(7 * p) + 0.11 * sin(13 * p)
    )
  })
  sample('rotor', 0.5, (t) => {
    const p = tau * 54 * t + 0.13 * sin(tau * 8 * t)
    return Math.tanh(
      0.56 * sin(p) + 0.62 * sin(3 * p) + 0.3 * sin(5 * p) + 0.23 * sin(8 * p) + 0.08 * sin(14 * p)
    )
  })
  sample('boxer', 0.5, (t) => {
    const p = tau * 42 * t + 0.15 * sin(tau * 6 * t)
    return Math.tanh(
      (1 + 0.24 * sin(tau * 22 * t)) *
        (0.83 * sin(p) + 0.68 * sin(2 * p) + 0.42 * sin(3 * p) + 0.24 * sin(6 * p) + 0.16 * sin(9 * p))
    )
  })
  sample('induction', 0.5, (t) => {
    const p = tau * 58 * t + 0.036 * sin(tau * 18 * t)
    return Math.tanh(
      0.48 * sin(p) + 0.74 * sin(2 * p) + 0.31 * sin(5 * p) + 0.16 * sin(10 * p) + 0.11 * sin(11 * p)
    )
  })
  sample('triple', 0.5, (t) => {
    const p = tau * 46 * t + 0.08 * sin(tau * 10 * t)
    return Math.tanh(
      0.55 * sin(p) + 0.83 * sin(3 * p) + 0.41 * sin(6 * p) + 0.24 * sin(9 * p) + 0.17 * sin(14 * p)
    )
  })
  // All tones and modulators repeat on a half-second boundary.
  sample('cam', 0.5, (t) => {
    const p = tau * 50 * t + 0.14 * sin(tau * 12 * t)
    return 0.44 * sin(3 * p) + 0.24 * sin(5 * p) + 0.16 * sin(7 * p) + 0.11 * sin(9 * p)
  })
  sample('stack', 0.5, (t) => {
    const p = tau * 42 * t
    return (
      (0.73 + 0.27 * sin(tau * 22 * t)) *
      Math.tanh(
        0.78 * sin(p) + 0.53 * sin(2 * p) + 0.48 * sin(4 * p) + 0.33 * sin(5 * p) + 0.22 * sin(11 * p)
      )
    )
  })
  sample('gear', 0.5, (t) => {
    const p = tau * 46 * t + 0.07 * sin(tau * 28 * t)
    return 0.45 * sin(3 * p) + 0.33 * sin(6 * p) + 0.17 * sin(9 * p) + 0.06 * sin(12 * p)
  })
  sample('port', 0.5, (t) => {
    const p = tau * 54 * t + 0.23 * sin(tau * 8 * t)
    return 0.43 * sin(2 * p) + 0.33 * sin(3 * p) + 0.16 * sin(6 * p) + 0.12 * sin(12 * p)
  })
  sample('fan', 0.5, (t) => {
    const p = tau * 58 * t + 0.024 * sin(tau * 20 * t)
    return 0.41 * sin(2 * p) + 0.28 * sin(4 * p) + 0.21 * sin(5 * p) + 0.08 * sin(10 * p)
  })
  // Tire beds. A few scattered chips over low rolling noise, a narrow
  // resonant scrape on frost, and paired axle strikes on raised seams.
  let chips = 0,
    rumble = 0
  sample('grit', 1, (t) => {
    rumble += (noise() - rumble) * 0.065
    chips = noise() > 0.988 ? 0.55 : chips * 0.945
    return Math.tanh(2.65 * rumble + chips * noise()) * Math.min(1, t * 90, (1 - t) * 90)
  })
  sample('frost', 1, (t) => {
    const p = tau * 534 * t + 0.95 * sin(tau * 17 * t) + 0.6 * sin(tau * 33 * t)
    return (
      (0.19 + 0.11 * sin(tau * 7 * t)) * sin(p) +
      0.1 * sin(2 * p) +
      0.14 * sin(tau * 811 * t + 0.54 * sin(tau * 21 * t)) +
      0.34 * hiss()
    )
  })
  // Grinding metal, with two narrow resonances over wheel-speed chatter.
  sample('rail', 1, (t) => {
    const chatter = 0.6 + 0.22 * sin(tau * 37 * t) + 0.18 * sin(tau * 71 * t)
    return (
      chatter *
      (0.52 * hiss() + 0.29 * sin(tau * 673 * t + 2 * sin(tau * 19 * t)) + 0.14 * sin(tau * 1193 * t)) *
      Math.min(1, t * 90, (1 - t) * 90)
    )
  })
  // Bare ice under steel wheels: two thin voices that beat against each other, and a breath of scraping
  sample('sing', 1, (t) => {
    const a = 0.5 + 0.5 * sin(tau * 3 * t),
      b = 0.5 + 0.5 * sin(tau * 5 * t + 1.1)
    return (
      0.3 * a * sin(tau * 1244 * t + 1.6 * sin(tau * 4 * t)) +
      0.21 * b * sin(tau * 1866 * t + 1.2 * sin(tau * 7 * t)) +
      0.09 * sin(tau * 2794 * t + 0.8 * sin(tau * 11 * t)) * a * b +
      0.13 * hiss()
    )
  })
  sample('ribs', 0.5, (t) => {
    const u = t % 0.125
    const hit = (x) =>
      x < 0 ? 0 : exp(-76 * x) * (0.7 * sin(tau * 112 * x) + 0.3 * sin(tau * 471 * x) + 0.38 * noise())
    return Math.tanh(1.5 * hit(u) + hit(u - 0.067))
  })
  // One short pressure sweep. Its pitch and bandwidth drop as the source
  // passes the listener and the tail fades out behind them.
  let low = 0
  sample('pass', 0.42, (t) => {
    const u = t / 0.42
    low += (noise() - low) * (0.54 - 0.48 * u)
    const pressure = sin(tau * (480 * t - 416 * t * t))
    return (0.84 * low + 0.16 * pressure) * Math.min(1, t * 28) * (1 - u) ** 2
  })
  // Rolling debris under a low double pulse, separate from the music.
  let rock = 0
  sample('rumble', 2, (t) => {
    rock += (noise() - rock) * 0.039
    const phase = tau * 54 * t + 1.8 * sin(tau * 3 * t)
    return (
      Math.tanh(3.1 * rock + 0.33 * sin(phase) + 0.22 * sin(phase * 1.5) + 0.14 * sin(tau * 114 * t)) *
      Math.min(1, t * 50, (2 - t) * 50)
    )
  })
  sample('ride', 0.36, (t) => {
    const r = tau * t
    const bell = 0.19 * sin(2381 * r) + 0.15 * sin(3127 * r) + 0.11 * sin(4591 * r) + 0.08 * sin(5083 * r)
    return bell * exp(-17 * t) + 0.86 * hiss() * exp(-10 * t)
  })
  forge(sample, noise)
  brew(samples, queue, ctx)
  return samples
}

function gain(ctx, to, level = 1) {
  const g = ctx.createGain()
  g.gain.value = level
  g.connect(to)
  return g
}

// A short stereo tap gives the leads and pickup sounds a little space.
function mixer(ctx, master) {
  const score = gain(ctx, master, 0.8),
    effects = gain(ctx, master)
  const music = gain(ctx, score),
    fx = gain(ctx, effects)
  function pan(to, x) {
    const p = ctx.createStereoPanner()
    p.pan.value = x
    p.connect(to)
    return p
  }
  const echo = ctx.createDelay()
  echo.delayTime.value = 0.222
  echo.connect(pan(score, -0.55))
  echo.connect(gain(ctx, echo, 0.19))
  const melody = pan(music, 0.11)
  melody.connect(gain(ctx, echo, 0.22))
  const room = ctx.createDelay()
  room.delayTime.value = 0.046
  melody.connect(gain(ctx, room, 0.26))
  room.connect(pan(music, 0.73))
  return {
    score,
    effects,
    music,
    fx,
    melody,
    keys: pan(music, -0.29),
    answer: pan(music, 0.39),
    hats: pan(music, 0.24),
  }
}

const pitch = (note) => 2 ** ((note - 57) / 12) // the instrument bank is tuned to A3
const sustain = { mallet: 0.045, glass: 0.18, bass: 0.8, pulse: 0.21, pad: 0.85 }
const drums = new Set(['kick', 'snare', 'tom', 'hat', 'ride'])
function tied(pattern, i) {
  let n = 1
  while (pattern[i + n] === '-') n++
  return n
}

// Five persistent mono loops, one per grid slot. A driver's pitch and pan
// follow them even as their position in the standings changes.
function rivalMix(sound) {
  const ctx = sound.ctx,
    bus = gain(ctx, sound.chassis, 0)
  const voicesBySlot = ['twin', 'rotor', 'boxer', 'induction', 'triple']
  const voices = [0.93, 1.04, 0.87, 1.1, 1.018].map((pitch, i) => {
    const pan = ctx.createStereoPanner()
    pan.connect(bus)
    const motor = sound.loop(voicesBySlot[i], pan, pitch)
    return { pitch, pan, motor, gap: 0, level: 0, ready: 0 }
  })
  let current = null,
    last = 0,
    next = 0,
    ready = 0
  return (race, t) => {
    if (current !== race) {
      current = race
      bus.gain.setTargetAtTime(race ? 1 : 0, t, 0.019)
      last = race?.time ?? 0
      ready = t + 0.22
      next = 0
      for (const v of voices) {
        v.motor.volume.setTargetAtTime(0, t, 0.019)
        v.ready = 0
      }
    }
    if (!race || t < next) return
    // Smooth between control samples on the audio clock. Doppler comes
    // from relative velocity along the line of sight, not the lap order.
    next = t + 0.025
    const p = race.player,
      c = Math.cos(p.heading),
      s = Math.sin(p.heading)
    const len = race.course.len,
      dt = race.time - last
    last = race.time
    let power = 0
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i],
        r = race.cars[i]
      v.level = 0
      if (!r || r.rescue) {
        v.gap = 0
        continue
      }
      const dx = race.course.dx(r.x - p.x),
        dy = r.y - p.y,
        dz = r.z - p.z
      const d2 = dx * dx + dy * dy + dz * dz
      const delta = r.s - p.s,
        gap = delta - len * Math.round(delta / len)
      const prev = v.gap
      v.gap = gap
      if (d2 >= 48 * 48) continue
      const distance = Math.sqrt(d2 + 5)
      const pan = (dx * c + dz * s) / distance
      v.pan.pan.setTargetAtTime(0.91 * pan, t, 0.028)
      const radial = ((p.vx - r.vx) * dx + (p.vz - r.vz) * dz) / distance
      const shift = 1 + Math.max(-0.17, Math.min(0.17, radial / 142))
      const speed = Math.min(1, Math.abs(r.speed) / 50)
      const gear = speed < 0.4 ? 0 : speed < 0.76 ? 1 : 2
      const rpm = 1 + 2.24 * speed - 0.33 * gear + (r.boost > 0 ? 0.41 : 0) + (r.air > 0.2 ? 0.16 : 0)
      v.motor.rate.setTargetAtTime(v.pitch * rpm * shift, t, 0.055)
      const range = Math.max(0, Math.min(1, (48 - distance) / 12)) / (1 + d2 / 80)
      v.level = range * (0.45 + 0.55 * speed + (r.boost > 0 ? 0.15 : 0))
      power += v.level * v.level
      // Gate on crossing the same stretch of road, ignoring camera turns,
      // tightly spaced contacts and jumps between positions after a reset.
      if (
        t >= ready &&
        t >= v.ready &&
        dt > 0 &&
        dt < 0.22 &&
        d2 < 100 &&
        ((prev < 0 && gap >= 0) || (prev > 0 && gap <= 0))
      ) {
        const speedDiff = Math.abs(gap - prev) / dt
        if (speedDiff < 2.5 || speedDiff > 94) continue
        const strength = Math.min(1, 0.32 + speedDiff / 19)
        const src = ctx.createBufferSource()
        src.buffer = sound.samples.pass
        src.playbackRate.value = 0.79 + 0.48 * strength
        const level = gain(ctx, v.pan, 0.35 * strength * range)
        src.connect(level)
        src.onended = () => {
          src.disconnect()
          level.disconnect()
        }
        src.start(t)
        v.ready = t + 0.85
        ready = t + 0.12
      }
    }
    // Leave headroom for the local engine and pickup cues on a busy grid.
    const mix = 0.104 / Math.sqrt(Math.max(1, power / 1.32))
    for (const v of voices) v.motor.volume.setTargetAtTime(mix * v.level, t, 0.039)
  }
}

import { panes } from './juniper-sound.js'
export class Sound {
  constructor() {
    this.state = 'title'
    this.musicLevel = 0.8
    this.effectsLevel = 1
    this.muted = false
    this.cue = cues[0]
    this.engine = engines[0]
    this.lift = -1
    this.voices = new Set()
  }

  // Preserve the noise sequence even if Enter arrives during the bake.
  expect(id) {
    this.wish = id
    this.samples?.need?.(id)
  }
  warm() {
    if (this.ctx || this.samples || !globalThis.AudioBuffer) return
    this.queue = []
    this.samples = bank(null, this.queue)
    if (this.wish !== undefined) this.expect(this.wish)
    const batch = () => {
      const end = performance.now() + 3
      while (this.queue.length && performance.now() < end) this.queue.shift()()
      if (this.queue.length) requestAnimationFrame(batch)
    }
    requestAnimationFrame(batch)
  }
  unlock() {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context || document.hidden) return
    if (!this.ctx) {
      // Chrome can take a long time opening the default output device.
      // Build the graph on a stopped clock while it opens asynchronously.
      // No device is queried by name. Playback always uses the system default.
      const asyncOutput = !this.direct && Context.prototype.setSinkId
      let c
      if (asyncOutput)
        try {
          c = new Context({ sinkId: { type: 'none' }, sampleRate: 48000 })
        } catch {}
      this.ctx = c ??= new Context()
      if (c.sinkId?.type === 'none') {
        this.opening = true
        c.suspend()
          .then(() => c.setSinkId(''))
          .then(
            () => {
              this.opening = false
              if (!document.hidden) c.resume().catch(() => {})
            },
            () => {
              // A browser may expose the method but block output selection.
              c.close().catch(() => {})
              this.ctx = null
              this.voices.clear()
              this.opening = false
              this.direct = true
              this.unlock()
            }
          )
      }
      while (this.queue?.length) this.queue.shift()()
      this.samples ??= bank(c)
      if (this.wish !== undefined) this.expect(this.wish)
      this.master = gain(c, c.destination, this.muted ? 0 : 0.82)
      this.mix = mixer(c, this.master)
      this.mix.score.gain.value = this.musicLevel
      this.mix.effects.gain.value = this.effectsLevel
      for (const k of ['tick', 'loop', 'still', 'mode']) delete this[k] // if the output was refused, this is the second time: take the hooks of rush.js off first
      this.setupDrive()
      this.rush = new Rush(this)
      this.nextBeat = c.currentTime + 0.035
      this.step = 0
      this.levels()
      this.schedule()
      // Schedule off the audio clock. No note timing depends on render speed.
      if (!this.timer) {
        this.timer = window.setInterval(() => {
          if (this.ctx) this.schedule()
        }, 40)
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) this.ctx?.suspend().catch(() => {})
          else this.unlock()
        })
      }
    }
    if (!this.opening && this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
  }

  setupDrive() {
    const c = this.ctx,
      bus = (this.chassis = gain(c, this.mix.effects, 1.16))
    this.filter = c.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.connect(bus)
    this.motor = this.loop(this.engine.motor, this.filter)
    this.turbine = this.loop(this.engine.top, bus)
    this.wind = this.loop('air', this.mix.effects)
    this.jet = this.loop('air', bus, 0.64)
    this.skid = this.loop('air', bus, 2.2)
    this.grit = this.loop('grit', bus)
    this.rail = this.loop('rail', bus)
    this.frost = this.loop('frost', bus)
    this.sing = this.loop('sing', bus)
    this.ribs = this.loop('ribs', bus)
    // Helmet mix. Two short wall returns, no feedback and no echoes on
    // the score, wind or UI. Share the same nodes across every course.
    const walls = c.createBiquadFilter()
    walls.frequency.value = 1550
    this.send = gain(c, walls, 0)
    bus.connect(this.send)
    for (const [time, side] of [
      [0.057, -0.66],
      [0.093, 0.66],
    ]) {
      const delay = c.createDelay(),
        pan = c.createStereoPanner()
      delay.delayTime.value = time
      pan.pan.value = side
      walls.connect(delay)
      delay.connect(pan)
      pan.connect(this.mix.effects)
    }
  }

  loop(name, to, rate = 1) {
    const c = this.ctx,
      src = c.createBufferSource(),
      level = gain(c, to, 0)
    src.buffer = this.samples[name] || null
    src.playbackRate.value = rate
    src.loop = true
    src.connect(level)
    src.start()
    return {
      rate: src.playbackRate,
      volume: level.gain,
      retire: () => {
        const now = c.currentTime
        level.gain.setTargetAtTime(0, now, 0.008)
        src.onended = () => {
          src.disconnect()
          level.disconnect()
        }
        src.stop(now + 0.05)
      },
    }
  }

  grid(kart) {
    this.lift = -1
    const engine = engines[kart] || engines[0]
    if (this.engine === engine) return
    this.engine = engine
    if (!this.ctx) return
    // Changing a kart replaces only these two sources, once at the grid.
    this.motor.retire()
    this.turbine.retire()
    this.motor = this.loop(engine.motor, this.filter)
    this.turbine = this.loop(engine.top, this.chassis)
  }

  finalLap() {
    if (this.lift < 0) this.lift = 0
  }

  balance(music, effects) {
    const level = (n) => Math.max(0, Math.min(1, Number(n) || 0))
    this.musicLevel = level(music)
    this.effectsLevel = level(effects)
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.mix.score.gain.setTargetAtTime(this.musicLevel, t, 0.025)
    this.mix.effects.gain.setTargetAtTime(this.effectsLevel, t, 0.025)
  }

  mute(value) {
    this.muted = value
    if (this.ctx) this.master.gain.setTargetAtTime(value ? 0 : 0.82, this.ctx.currentTime, 0.018)
  }

  // A song of its own for a place outside the race: from then on mode(name) plays it. A name nobody has taught plays the title
  learn(name, song) {
    ;(this.known ??= {})[name] = compile(song)
  }

  mode(state, courseId = 0) {
    this.state = state
    if (state !== 'drive' && state !== 'pause') this.lift = -1
    // Pause keeps the current arrangement running quietly under the menu.
    const track = cues[songs[courseId]]
    const next = state === 'pause' ? this.cue : state === 'drive' ? track : this.known?.[state] || cues[0]
    if (next !== this.cue) {
      this.cue = next
      if (this.ctx) {
        const t = this.ctx.currentTime,
          fader = this.mix.music.gain
        fader.cancelScheduledValues(t)
        fader.setTargetAtTime(0, t, 0.007)
        for (const src of this.voices) src.stop(t + 0.037)
        this.voices.clear()
        this.nextBeat = t + 0.068
        this.step = 0
        this.levels(0.04)
        this.schedule()
        return
      }
    }
    if (this.ctx) this.levels()
  }

  levels(delay = 0) {
    const t = this.ctx.currentTime
    this.mix.music.gain.setTargetAtTime(this.state === 'pause' ? 0.29 : 1, t + delay, 0.045)
    this.update(0, false, false, false)
  }

  update(speed, drift, boost, airborne, race, rumble = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return
    const t = this.ctx.currentTime,
      drive = this.state === 'drive'
    const pack = drive && !this.muted && race?.cars.length ? race : null
    if (pack && !this.rivals) this.rivals = rivalMix(this)
    this.rivals?.(pack, t)
    ;(this.kit ??= new KitSound(this)).update(drive && !this.muted && race ? race : null, t) // also in a time trial: the moves are there
    const v = Math.max(0, Math.min(Math.abs(speed), 1))
    const track = drive ? race?.course : null,
      p = race?.player
    const type = track?.surface,
      deep = type === 4 || !!p?.wet,
      ice = type === 1 || deep,
      icy = type === 1 && !deep && track?.road?.slick ? track.road.slick(p.s, p.side) : null
    const s = track ? ((p.s % track.len) + track.len) % track.len : 0
    let echo = deep ? 0.16 : 0,
      grate = false
    if (track?.data?.trench) {
      const { trench, grates } = track.data
      echo = s > trench[0] && s < trench[1] ? 0 : 0.31
      for (let i = 0; i < grates.length; i++) {
        const g = grates[i]
        if (Math.abs(s - g[0]) < g[1]) grate = true
      }
    } else if (track?.data?.bore) {
      const bore = track.data.bore
      if (s > bore[0] && s < bore[1]) echo = 0.36
    }
    this.send.gain.setTargetAtTime(echo, t, 0.069)
    // Wheel centres are one metre either side of the kart. The striped
    // curbs run from 7.91 to 8.55, changing colour every two road rows.
    const edge =
      p?.side > 500
        ? track.road.edge(p.s, p.side) + 8.7
        : Math.abs(p?.side ?? 0) + (track?.road ? 8.7 - track.road.half(s) : 0) // measured from the edge of the tarmac
    const onCurb = Math.abs(Math.abs(edge - 8.23) - 1) < 0.54
    const roll = drive && !airborne ? v : 0
    // Paved runoff still has a striped curb, but the tires stay on asphalt.
    const shoulder =
      edge > 8.1 && track?.road?.kind(s, p.side) !== 'apron' ? Math.min(1, (edge - 8.1) * 1.65) : 0
    const scrub = drift ? 1 : 0.24 * Math.abs(p?.steer ?? 0)
    this.ribs.rate.setTargetAtTime(Math.max(0.35, v * (grate ? 2.6 : 1.25)), t, 0.024)
    this.ribs.volume.setTargetAtTime(grate || onCurb ? 0.21 * roll : 0, t, 0.012)
    this.grit.rate.setTargetAtTime(0.53 + 0.8 * v, t, 0.042)
    if (track?.turn) panes(this, race, s, v, roll > 0 && !(p.side > 500)) // the joints of the glass road
    const scrape = drive ? 0.094 * (p?.scrape ?? 0) : 0
    if (this.rail) {
      this.rail.rate.setTargetAtTime(0.52 + 0.86 * v, t, 0.04)
      this.rail.volume.setTargetAtTime(drive ? 0.33 * (p?.grind || 0) : 0, t, 0.024)
    }
    // Callisto: grit rattles under the wheels, bare ice sings, louder the harder it is leant on
    const lies = roll && race.dust ? race.dust.under(p.s, p.side) : 1,
      bare = 1 - Math.min(1, lies)
    this.grit.volume.setTargetAtTime(
      (scrape +
        roll *
          (type === 6
            ? 0
            : ice
              ? icy === null
                ? 0.055 * shoulder
                : 0.105 * (1 - icy) + 0.03 * shoulder
              : 0.034 + 0.16 * shoulder + 0.033 * scrub)) *
        (race?.dust ? (1.5 + 2 * Math.max(0, lies - 1)) * (1 - 0.85 * bare) : 1),
      t,
      0.022
    )
    this.sing.rate.setTargetAtTime(0.62 + 0.42 * v + 0.06 * scrub, t, 0.06)
    this.sing.volume.setTargetAtTime(roll * bare * bare * (0.05 + 0.11 * scrub), t, 0.03)
    this.frost.rate.setTargetAtTime(0.5 + 0.64 * v, t, 0.049)
    this.frost.volume.setTargetAtTime(
      ice ? roll * ((icy === null ? 0.019 : 0.01 + 0.06 * icy) + 0.14 * scrub + 0.11 * shoulder) : 0,
      t,
      0.035
    )
    // Gear changes give a momentary dip in revs, with a quicker rise under boost.
    const gear = v < 0.42 ? 0 : v < 0.74 ? 1 : 2
    const e = this.engine
    const rpm =
      e.rpm *
      ((race?.armed ? 1.87 : 1) + 2.67 * v - e.drop * gear + (boost ? 0.6 : 0) + (airborne ? 0.28 : 0))
    this.motor.rate.setTargetAtTime(rpm, t, boost ? e.lag * 0.5 : e.lag)
    this.motor.volume.setTargetAtTime(drive ? e.body * (0.052 + v * 0.054) : 0, t, 0.046)
    this.turbine.rate.setTargetAtTime(rpm * 1.014, t, e.spool)
    this.turbine.volume.setTargetAtTime(drive ? e.detail * (0.021 + v * 0.057) : 0, t, 0.071)
    if (drive && rumble > 0 && !this.rumble) this.rumble = this.loop('rumble', this.mix.effects)
    this.rumble?.volume.setTargetAtTime(drive ? 0.22 * Math.min(1, Math.max(0, rumble)) : 0, t, 0.045)
    this.filter.frequency.setTargetAtTime(deep ? 245 + v * 295 : 320 + v * 770, t, 0.085)
    const soaring = airborne && p?.leap?.fly
    this.wind.volume.setTargetAtTime(drive ? v * v * (soaring ? 0.21 : deep ? 0.045 : 0.102) : 0, t, 0.15)
    this.jet.volume.setTargetAtTime(drive && boost ? 0.22 : 0, t, 0.08)
    this.skid.volume.setTargetAtTime(drift ? roll * (ice ? 0.1 : 0.19) : 0, t, 0.027)
    this.rush?.update(t, drive && !this.muted && race ? race : null)
  }

  // Notes, glissandi and one-shot samples all use the same envelope.
  play(bus, name, time, rate, level, length, end = rate, attack = 0.004, tail = 0.026) {
    const c = this.ctx,
      src = c.createBufferSource(),
      amp = gain(c, bus)
    const a = amp.gain
    src.buffer = this.samples[name] || null
    src.loop = !drums.has(name)
    src.playbackRate.setValueAtTime(rate, time)
    if (rate !== end) src.playbackRate.exponentialRampToValueAtTime(end, time + length)
    else if (name === 'brass' || name === 'reed' || name === 'drive') {
      // A short pitch bend, played identically at every pitch.
      src.playbackRate.setValueAtTime(rate * 0.961, time)
      src.playbackRate.exponentialRampToValueAtTime(rate, time + 0.032)
    }
    a.setValueAtTime(0, time)
    a.linearRampToValueAtTime(level, time + attack)
    a.exponentialRampToValueAtTime(level * (sustain[name] ?? 0.83), time + length)
    a.linearRampToValueAtTime(0, time + length + tail)
    src.connect(amp)
    if (bus !== this.mix.fx) {
      this.voices.add(src)
      src.onended = () => this.voices.delete(src)
    }
    src.start(time)
    src.stop(time + length + tail + 0.002)
  }

  schedule() {
    const c = this.ctx,
      song = this.cue
    if (c.state !== 'running' || document.hidden) return
    // Skip stale steps after the browser stalls instead of firing a burst.
    while (this.nextBeat < c.currentTime + 0.165) {
      // Keep the current melody and beat phase. Accelerate over one bar.
      const lift = this.lift < 0 ? 0 : (this.lift + 1) / 16
      const step = song.step / (1 + 0.09 * lift)
      if (this.nextBeat >= c.currentTime - 0.015) {
        this.tick(song, song.bars[this.step >> 4], this.step % 16, this.nextBeat, step, lift)
      }
      this.nextBeat += step * (1 + (this.step % 2 ? -song.swing : song.swing))
      if (this.lift >= 0 && this.lift < 15) this.lift++
      this.step = (this.step + 1) % (song.bars.length * 16)
    }
  }

  tick(song, bar, i, t, step = song.step, lift = 0) {
    const { notes, chord, row, lead, bridge, response, fill } = bar
    const { key } = song,
      m = this.mix
    const drum = (name, vol, len, rate = 1, bus = m.music) =>
      this.play(bus, name, t, rate, vol, len, rate, 0.001, 0.009)
    const rolling = fill && i >= 10
    if (lift) {
      // The final lap adds a syncopated answer in the current chord.
      // The bridge keeps the racing pulse even when the lead rests.
      if (bridge && (i === 4 || i === 12)) drum('kick', 0.23 * lift, 0.22)
      if (i % 4 === 2) drum('ride', (i === 2 || i === 10 ? 0.145 : 0.106) * lift, 0.23, 0.91, m.hats)
      if (!response && i % 4 === 3) drum('hat', 0.085 * lift, 0.047, 1.4, m.hats)
      if (!rolling && (i === 3 || i === 6 || i === 11 || i === 14)) {
        const tone = chord[i === 3 ? 1 : i === 6 ? 3 : i === 11 ? 2 : 4] + 12
        this.play(m.answer, song === cues[2] ? 'glass' : 'mallet', t, pitch(tone), 0.156 * lift, step * 1.66)
      }
      if (!i && row % 4 === 0) drum('hat', 0.115 * lift, 0.39, 0.54, m.hats)
    }
    if (bridge ? i === 0 || i === 7 : song.kick[i] === 'x') drum('kick', 0.36, 0.266)
    if (rolling) {
      if (i !== 13) drum(i < 12 ? 'snare' : 'tom', i % 2 ? 0.12 : 0.23, 0.19, 1.5 - (i - 10) * 0.16)
    } else if (bridge ? i === 8 : song.snare[i] === 'x') drum('snare', 0.29, 0.21)
    else if (!bridge && i === 15 && row % 2) drum('snare', 0.072, 0.08, 0.95)
    if (!i && !row) drum('hat', 0.137, 0.41, 0.69, m.hats)
    else if (i % 2 === 0 || response) {
      const open = i % 4 === 2 && !bridge
      drum('hat', open ? 0.101 : i % 2 ? 0.034 : 0.06, open ? 0.112 : 0.029, open ? 1 : 1.24, m.hats)
    }

    const bass = bridge ? '0-----.7h---.7..' : song.bass
    const note = bass[i]
    if (note !== '.' && note !== '-') {
      const offset = note === 'h' ? 12 : Number(note)
      this.play(
        m.music,
        'bass',
        t,
        pitch(chord[0] + offset),
        offset ? 0.148 : 0.202,
        step * (tied(bass, i) - 0.12)
      )
    }
    if (bridge ? i === 0 : song.comp[i] === 'x') {
      const pad = bridge || song.keys === 'pad',
        len = bridge || song === cues[0] ? 15 : pad ? 7 : 1.79
      for (let j = 1; j <= 4; j++) {
        const speed = pitch(chord[j])
        this.play(
          m.keys,
          bridge ? 'pad' : song.keys,
          t + 0.006 * j,
          speed,
          pad ? 0.047 : 0.066,
          step * len,
          speed,
          pad ? 0.065 : 0.005,
          pad ? 0.21 : 0.06
        )
      }
    }
    // Sustained fifths behind the syncopated chords.
    if (i === 0 && !bridge && song.keys === 'pulse') {
      for (const interval of [12, 19]) {
        const p = pitch(chord[0] + interval)
        this.play(m.keys, 'pad', t, p, 0.055, step * 15, p, 0.122, 0.156)
      }
    }
    // Step through the keyboard voicing for a quiet second line.
    if (i % 2 === 0 && (bridge || row % 4 >= 2 || response)) {
      const arp = chord[[1, 3, 2, 4, 3, 4, 2, 3][i >> 1]] + 12
      this.play(m.answer, bridge ? 'glass' : 'pulse', t, pitch(arp), bridge ? 0.079 : 0.063, step * 1.66)
    }
    if (notes[i] !== '.' && notes[i] !== '-') {
      const count = tied(notes, i),
        midi = 60 + key + scale.indexOf(notes[i])
      const freq = pitch(midi),
        length = step * (count - 0.19)
      const percussive = lead === 'glass'
      const level = (percussive ? 0.22 : 0.153) * (count === 1 ? 0.83 : 1)
      this.play(
        m.melody,
        lead,
        t,
        freq,
        level,
        length,
        freq,
        percussive ? 0.003 : 0.011,
        percussive ? 0.14 : 0.064
      )
      if (response && count >= 2) {
        // Double the tune in close harmony using the next chord tone below it.
        let harmony = midi - 12
        for (let j = 1; j <= 4; j++) {
          const voice = chord[j] + 12 * Math.floor((midi - 3 - chord[j]) / 12)
          harmony = Math.max(harmony, voice)
        }
        this.play(m.answer, 'pad', t + 0.018, pitch(harmony), 0.105, length)
      } else if (count >= 3) {
        this.play(m.answer, 'drive', t + 0.017, freq * 0.497, 0.085, length)
      }
    }
  }

  // kart: whose it is, 0 or nothing the player
  fx(name, strength = 1, kart = 0, label) {
    if (this.ctx && this.state === 'drive' && this.ctx.state !== 'running') return
    if (this.ctx && !this.muted && this.rush?.fx(name, strength, kart, label)) return
    if (!this.ctx || this.muted || (this.kit ??= new KitSound(this)).fx(name, strength, kart) || kart) return
    const off = this.off,
      t = this.ctx.currentTime + 0.004 + (off?.lag || 0),
      bus = off?.node ?? this.mix.fx,
      key = this.cue.key
    const slide = (tone, a, b, level, len, delay = 0) => {
      this.play(bus, tone, t + delay, pitch(a + key), level, len, pitch(b + key), 0.005, 0.045)
    }
    const notes = (tone, sequence, step, level, len) => {
      sequence.forEach((n, i) => {
        if (n !== null) slide(tone, n, n, level, len, i * step)
      })
    }
    const splash = (level, len, start, end) => {
      this.play(bus, 'air', t, start, level, len, end, 0.008, 0.058)
    }
    switch (name) {
      case 'select':
        notes('mallet', [76, 81], 0.043, 0.17, 0.082)
        break
      case 'start':
        slide('drive', 36, 60, 0.108, 0.42)
        slide('reed', 43, 67, 0.093, 0.42)
        splash(0.22, 0.36, 0.36, 3.6)
        break
      case 'star':
        notes('glass', [81, 88, 93], 0.055, 0.184, 0.25)
        notes('beep', [69, 76], 0.055, 0.088, 0.076)
        break
      case 'bank':
        notes('mallet', [69, 76, 81, 88], 0.069, 0.15, 0.19)
        break
      case 'trick':
        slide('pulse', 64, 81, 0.082, 0.16)
        splash(0.14, 0.24, 0.9, 3)
        break
      case 'ring':
        notes('mallet', [64, 67, 72, 76, 79], 0.042, 0.196, 0.27)
        notes('glass', [76, 79, 84, 88, 91], 0.042, 0.135, 0.32)
        break
      case 'jump':
        slide('pulse', 37, 61, 0.145, 0.19)
        splash(0.18, 0.1, 1.6, 0.72)
        break
      case 'skip':
        slide('reed', 48, 76, 0.104, 0.177)
        notes('glass', [64, 71, 76], 0.061, 0.124, 0.3)
        splash(0.28, 0.18, 0.58, 2.8)
        break
      case 'covered':
        notes('mallet', [69, 64], 0.048, 0.09, 0.073)
        break
      case 'boost':
        slide('drive', 31, 59, 0.144, 0.342)
        splash(0.365, 0.32, 0.42, 3.2)
        break
      case 'shower':
        // Two faint whistles passing overhead.
        slide('glass', 86, 54, 0.078, 0.48)
        slide('reed', 78, 47, 0.061, 0.6, 0.29)
        splash(0.125, 0.71, 2.3, 0.35)
        break
      case 'impact':
        // Sharp fracture at the rim followed by the ground wave.
        this.play(bus, 'snare', t, 0.87, 0.185, 0.24)
        this.play(bus, 'tom', t + 0.044, 0.82, 0.34, 0.41)
        this.play(bus, 'rumble', t + 0.09, 1.12, 0.41, 1.26, 0.57, 0.037, 0.35)
        this.play(bus, 'grit', t + 0.26, 1.48, 0.21, 0.68, 0.6, 0.085, 0.19)
        break
      case 'storm':
        // A descending radio whistle and a quiet harmonic above it.
        slide('glass', 84, 49, 0.094, 0.84)
        slide('pulse', 74, 43, 0.072, 0.73, 0.105)
        slide('pad', 43, 36, 0.13, 1.21, 0.15)
        break
      case 'induction':
        // A pair of coils singing higher as the racing line narrows.
        slide('reed', 39, 56, 0.075, 0.84)
        slide('pulse', 51, 68, 0.086, 0.73, 0.17)
        notes('glass', [57, 64, 69, 76], 0.177, 0.07, 0.3)
        break
      case 'fracture':
        // Brittle snap, falling pitch of a plate under tension, then
        // the long low resonance conducted through the chassis.
        this.play(bus, 'snare', t, 1.52, 0.22, 0.12)
        this.play(bus, 'glass', t, 3.2, 0.082, 0.35, 0.34)
        this.play(bus, 'glass', t + 0.046, 1.35, 0.115, 0.68, 0.18)
        this.play(bus, 'tom', t + 0.072, 0.56, 0.27, 0.29)
        this.play(bus, 'rumble', t + 0.044, 1.45, 0.4, 1.22, 0.64, 0.036, 0.28)
        splash(0.17, 0.68, 2.45, 0.38)
        break
      case 'shatter':
        // A sheet of ice bursts: one hard crack, then it rains
        this.play(bus, 'snare', t, 1.15, 0.42, 0.16)
        this.play(bus, 'snare', t + 0.018, 0.62, 0.4, 0.26)
        this.play(bus, 'tom', t, 0.58, 0.34, 0.26)
        for (let i = 0; i < 14; i++)
          slide(
            i % 3 ? 'glass' : 'mallet',
            98 - ((i * 7) % 23) - i,
            95 - ((i * 7) % 23) - i,
            0.085 * (1 - i / 18),
            0.16,
            0.02 + i * 0.036 + 0.012 * (i % 4)
          )
        this.play(bus, 'grit', t + 0.03, 3.1, 0.24, 0.7, 1.2, 0.01, 0.3)
        break
      case 'strain':
        // A plate that bends: a low note that slides down and up again, with small breaks in it
        this.play(bus, 'glass', t, 0.15, 0.15, 1.15, 0.092, 0.22, 0.12)
        this.play(bus, 'glass', t + 1.1, 0.092, 0.13, 0.9, 0.128, 0.05, 0.5)
        this.play(bus, 'rumble', t, 0.62, 0.34, 1.9, 0.36, 0.3, 0.5)
        for (const [d, q] of [
          [0.34, 2.9],
          [0.47, 2.2],
          [0.93, 3.4],
          [1.31, 1.9],
        ])
          this.play(bus, 'grit', t + d, q, 0.1, 0.05, q * 0.6, 0.002, 0.04)
        break
      case 'horn':
        // The icebreaker: two low pipes, a little apart, and their echo from the ice
        for (const [d, len, v] of [
          [0, 1.5, 1],
          [1.85, 0.65, 0.8],
          [0.55, 1.5, 0.22],
          [2.4, 0.65, 0.18],
        ])
          for (const n of [33, 33.12, 40, 45.07])
            this.play(bus, 'reed', t + d, pitch(n), 0.105 * v, len, pitch(n - 0.18), 0.11, 0.3)
        break
      case 'drop':
        this.play(bus, 'air', t, 0.34, 0.3, 2.3, 1.9, 0.35, 0.12)
        this.play(bus, 'rumble', t, 1.5, 0.26, 1.5, 0.5, 0.03, 0.5)
        break
      case 'splash':
        // Slap, wall of water, then nothing but bubbles
        this.play(bus, 'snare', t, 0.46, 0.42, 0.3)
        this.play(bus, 'tom', t, 0.44, 0.42, 0.42)
        this.play(bus, 'air', t, 2.1, 0.5, 0.85, 0.2, 0.004, 0.35)
        this.play(bus, 'rumble', t + 0.05, 1.7, 0.4, 1.2, 0.32, 0.01, 0.5)
        for (let i = 0; i < 9; i++)
          slide(
            'mallet',
            44 + ((i * 5) % 13),
            58 + ((i * 7) % 15),
            0.085 - 0.006 * i,
            0.055,
            0.32 + i * 0.105 + 0.03 * (i % 3)
          )
        break
      case 'calve':
        // The far side lifts in stages. Two brittle cracks, then the low
        // vibration of the shelf, leaving space for the upcoming boosts.
        this.play(bus, 'grit', t, 2.7, 0.135, 0.14, 0.72, 0.002, 0.04)
        this.play(bus, 'snare', t + 0.115, 0.78, 0.12, 0.18)
        this.play(bus, 'glass', t + 0.13, 0.79, 0.064, 0.73, 0.22)
        this.play(bus, 'rumble', t + 0.17, 1.21, 0.27, 1.16, 0.59, 0.11, 0.31)
        break
      case 'groan':
        // The crust under load: stone dragging on stone, far down, before anything moves
        this.play(bus, 'rail', t, 0.17, 0.15, 1.5, 0.105, 0.42, 0.75)
        this.play(bus, 'rail', t + 0.55, 0.12, 0.12, 1.6, 0.155, 0.5, 0.8)
        this.play(bus, 'rumble', t, 0.74, 0.3, 2.1, 0.5, 0.4, 0.7)
        break
      case 'heave':
        // One lift: the rock lets go with a crack, then the whole road goes up on a long roll that swells and settles
        this.play(bus, 'tom', t, 0.4, 0.32, 0.6)
        this.play(bus, 'grit', t + 0.01, 0.5, 0.24, 0.8, 0.3, 0.01, 0.3)
        this.play(bus, 'rumble', t, 0.52, 0.46, 2.7, 0.86, 0.25, 0.8)
        this.play(bus, 'rail', t + 0.15, 0.09, 0.15, 2.2, 0.16, 0.5, 0.6)
        this.play(bus, 'tom', t + 2.15, 0.55, 0.16, 0.4)
        break
      case 'sink':
        // Stone slides back down, falling in pitch
        this.play(bus, 'rail', t, 0.15, 0.1, 2, 0.075, 0.3, 0.6)
        this.play(bus, 'rumble', t, 0.8, 0.24, 2.1, 0.42, 0.3, 0.4)
        break
      case 'shut':
        // The blocks settle back, heavy but short
        this.play(bus, 'tom', t, 0.5, 0.17, 0.3)
        this.play(bus, 'grit', t + 0.03, 0.7, 0.13, 0.4, 0.42, 0.02, 0.2)
        break
      case 'erupt':
        // Crack, pressure front, then the lower rolling sound from the scene.
        this.play(bus, 'snare', t, 0.52, 0.17, 0.32)
        this.play(bus, 'rumble', t, 1.65, 0.38, 1.16, 0.58, 0.041, 0.23)
        this.play(bus, 'tom', t + 0.135, 0.56, 0.21, 0.27)
        splash(0.24, 0.68, 1.15, 0.22)
        break
      case 'bomb':
        this.play(bus, 'rumble', t, 2.4, 0.34, 0.34, 0.71)
        this.play(bus, 'grit', t, 1.8, 0.31, 0.24, 0.57)
        this.play(bus, 'snare', t, 0.94, 0.235, 0.19)
        break
      case 'leap':
        // The normal jump cue fires on the same tick. Add a steel lip
        // and a widening rush of air, leaving its pitch sweep intact.
        this.play(bus, 'ribs', t, 1.35, 0.28, 0.126)
        this.play(bus, 'air', t + 0.045, 0.26, 0.32, 0.75, 2.6, 0.065, 0.25)
        break
      case 'touchdown':
        this.play(bus, 'tom', t, 0.62, 0.29, 0.22)
        this.play(bus, 'tom', t + 0.093, 0.86, 0.145, 0.12)
        this.play(bus, 'grit', t, 0.59, 0.27, 0.29, 1.23)
        splash(0.21, 0.17, 1.7, 0.38)
        break
      case 'land':
        this.play(bus, 'tom', t, 0.72, 0.161, 0.114)
        splash(0.157, 0.095, 1.6, 0.48)
        break
      case 'bump':
        this.play(bus, 'tom', t, 1.31, 0.14 * strength, 0.078)
        splash(0.13 * strength, 0.069, 1.9, 0.65)
        break
      case 'crash':
        this.play(bus, 'snare', t, 0.78, 0.055 + 0.22 * strength, 0.19 + 0.08 * strength)
        this.play(bus, 'tom', t, 0.64, 0.28 * strength, 0.16)
        slide('brass', 57, 31, 0.18 * strength, 0.224)
        splash(0.06 + 0.3 * strength, 0.23, 1.2, 0.28)
        break
      case 'lap':
        notes('beep', [72, 76, 79, null, 84], 0.061, 0.101, 0.11)
        notes('glass', [76, 79, 84, null, 88], 0.061, 0.142, 0.23)
        break
      case 'cup': {
        // Brass call and response over a snare roll as the podium comes into view.
        const beat = 0.102
        for (let i = 0; i < 8; i++)
          this.play(bus, 'snare', t + (beat * i) / 2, 1 + i * 0.012, 0.032 + i * 0.013, 0.114)
        for (const [i, n, len] of [
          [4, 60, 2],
          [7, 60, 1],
          [8, 67, 4],
          [12, 69, 2],
          [14, 67, 2],
          [16, 72, 6],
          [22, 71, 2],
          [24, 72, 12],
        ]) {
          slide('brass', n, n, 0.141, beat * len * 0.93, i * beat)
          slide('organ', n - 12, n - 12, 0.096, beat * len * 0.93, i * beat)
          slide('glass', n + 12, n + 12, 0.106, 0.38, (i + 0.2) * beat)
        }
        for (const i of [4, 8, 16, 24]) {
          this.play(bus, 'kick', t + i * beat, 0.94, 0.24, 0.25)
          this.play(bus, 'hat', t + i * beat, 0.76, 0.104, 0.43)
        }
        for (const n of [48, 55, 64, 67]) slide('organ', n, n, 0.06, 0.99, 24 * beat)
        break
      }
      case 'win':
        notes('drive', [57, 60, 64, null, 67, null, 71, null, 72], 0.118, 0.164, 0.144)
        notes('glass', [69, 72, 76, null, 79, null, 83, null, 84, 88, 91, 96], 0.118, 0.136, 0.368)
        for (const n of [48, 55, 64, 67, 72]) slide('organ', n, n, 0.075, 0.68, 0.944)
        this.play(bus, 'hat', t + 0.944, 0.68, 0.174, 0.54)
        break
    }
  }
}
