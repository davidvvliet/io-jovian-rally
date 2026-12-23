// Made by lab/next/motion/patch.mjs out of lab/next/facts/facts.json, where the sources are. Never while driving
export const FACTS = {
  // the number is the course
  0: [
    'Solid rock has tides here. NASA puts them at up to 100 metres.',
    'The most volcanic world we know. Dozens of volcanoes are erupting right now.',
    'For every lap of Europa, Io does two. That steady tug keeps its volcanoes hot.',
    'One lava lake on Io is 200 km long, and parts of it look as smooth as glass.',
    'Nobody has ever found an impact crater on Io. Lava paints over them all.',
    "Every second, Jupiter's magnetic field strips about a ton of material off Io.",
    'The white patches are volcanic frost. The yellow is most likely sulphur.',
    'Jupiter looks 37 times as wide from here as the Moon does from Earth.',
  ],
  1: [
    "Under this ice there is probably twice as much water as in all Earth's oceans.",
    'The smoothest world we know. Its tallest peaks are only a few hundred metres high.',
    "Europa's ice may glow in the dark, lit up by Jupiter's radiation.",
    'The brown in the cracks may be sea salt, tanned by radiation.',
    'About 140 degrees below zero at noon. Ice this cold is as hard as rock.',
    'This ice makes about 1,000 tons of oxygen a day. A million people could breathe it.',
    "Europa's whole surface is younger than the first dinosaurs.",
    'Europa may have geysers 160 km high. Hubble saw hints, but nobody is sure yet.',
  ],
  2: [
    'The largest moon in the solar system. It is bigger than the planet Mercury.',
    'The only moon known to have its own magnetic field. It draws these auroras.',
    'The aurora here sways less than it should. A hidden salty ocean seems to hold it back.',
    'These grooves run for thousands of kilometres, with ridges up to 700 m high.',
    'A rock some 20 times the size of the dinosaur killer probably once hit Ganymede.',
    'Jupiter never rises or sets here. It always hangs in the same part of the sky.',
    'There is oxygen in the air here, but only a trace. Keep your helmet on.',
    "In 2034 Europe's Juice should be the first craft to orbit another planet's moon.",
  ],
  3: [
    'The oldest, most cratered ground we know. It is about 4 billion years old.',
    'One ancient impact left rings on Callisto that are at least 3,000 km across.',
    'There are spires of ice here up to 100 m tall, slowly wearing away.',
    'This dust was probably locked up in ice, until the ice turned to vapour.',
    'One day here lasts almost 17 days on Earth. This dawn takes its time.',
    "Callisto lies beyond Jupiter's main radiation belts. This is the calm moon.",
    "NASA once studied sending people to Jupiter's moons. It picked Callisto.",
    'The Sun looks five times smaller from here than it does from Earth.',
  ],
  4: [
    "Europa's ocean is probably 60 to 150 km deep. Our deepest trench is 11 km.",
    'Jupiter kneads Europa like dough. That warmth keeps this ocean from freezing.',
    'It may snow upwards here. Ice crystals float up and settle on the ceiling.',
    'NASA tested a robot that drives upside down under the ice, wheels on the ceiling.',
    "In one region, NASA's Juno found the ice overhead to be about 29 km thick.",
    'Europa may have hot springs on its seafloor. On Earth, such springs teem with life.',
    "Life at Earth's deep sea springs needs no sunlight. We only found it in 1977.",
    'A NASA probe is on its way. It arrives in 2030, with radar to look into this ice.',
  ],
  5: [
    'Lava builds its own tunnel. The crust sets hard while the inside keeps running.',
    'When the lava drains away, the tunnel stays. That is how caves like this form.',
    'One lava tube in Hawaii is over 65 km long. It may be the longest on Earth.',
    'Rock is a good blanket. Lava can run 10 km in a tube and cool by just 10 degrees.',
    'The longest active lava flow we know is on Io. It runs for hundreds of kilometres.',
    'One lava flow on Io pours out more than 100 tons of lava every second.',
    'The shade in one pit on the Moon stays at about 17 degrees, day and night.',
    'There may be a lava tube on the Moon big enough to hold a whole city.',
  ],
  6: [
    'Jupiter has rings too. Nobody knew until Voyager 1 flew past in 1979.',
    'These rings are dust, knocked off small moons by space rocks.',
    'The ring dust is microscopic, and dark like reddish soot.',
    'From here Jupiter looks over 100 times as wide as the Moon does from Earth.',
    'Little Amalthea, which feeds this ring, is the reddest thing in the solar system.',
    'Amalthea is a flying pile of rubble. More than half of it may be gaps.',
    'The moon Adrastea laps Jupiter in 7 hours. Jupiter itself needs almost 10 to turn.',
    "Adrastea's orbit is slowly shrinking. One day it will fall into Jupiter.",
  ],
  118: [
    'Nothing pulls you down here. The town spins, and that presses you to the ground.',
    "In 1974 the physicist Gerard O'Neill planned towns like this, inside a cylinder.",
    "O'Neill's largest cylinder was 32 km long, with room for millions of people.",
    'NASA studied space towns in the 1970s, and artists painted them, cocktails included.',
    "O'Neill gave his towns day and night with giant mirrors that open and close.",
    'Near the middle you weigh almost nothing. People could fly there by muscle power.',
    'In 1966 Gemini 11 swung round on a tether and made a tiny bit of gravity.',
    'Without weight, astronauts can lose over 1 percent of their bone density a month.',
  ],
}
export const JUPITER = [
  'Jupiter turns once in under 10 hours. No planet has a shorter day.',
  'More than 1,000 Earths would fit inside Jupiter.',
  'Add up every other planet, moon and rock. Jupiter is more than twice as heavy.',
  'Sunlight takes 43 minutes to get to Jupiter. To reach Earth it needs only 8.',
  'Jupiter has no ground to stand on. Just clouds, and then crushing pressure.',
  'In 1610 Galileo saw four dots circling Jupiter. You are racing on them.',
]
export const HONEST = [
  // where we bent the truth: on these courses, kit: only with power-ups
  { on: [2], line: 'Real auroras here are faint and mostly deep red. We mixed our own colours.' },
  { on: [3], line: 'The real Sun is a tiny, dazzling dot here. We drew it bigger so you can find it.' },
  { on: [4], line: 'The real ice is kilometres thick. We took a shortcut.' },
  { on: [5], line: 'Real lava tubes have no racing line. Somebody had to put one in.' },
  { on: [6], line: 'The real ring is so thin you could hardly see it. We gave it more dust and big rocks.' },
  { on: [118], line: 'Race fast enough against the spin and you would float. We hold you down a little.' },
  {
    on: [0, 1, 2, 3, 4, 5],
    line: 'Every moon pulls differently, just like the real ones. Only 3.5 times harder.',
  },
  { on: [0, 1, 2, 3, 5, 6], line: 'There is no air out here, so there is no sound. We brought our own.' },
  {
    on: [0, 1, 2, 3, 4, 5, 6, 118],
    kit: true,
    line: 'Nobody can strap a black hole to a kart. Please do not try.',
  },
]
export const POWERS = [
  // in the order of kit.js
  [
    'Most iron meteorites were probably once the core of an asteroid.',
    'In 1994 a comet hit Jupiter. It left a dark ring about the size of Earth.',
  ],
  [
    "Saturn's moon Enceladus shoots its geysers up at over 1,200 km an hour.",
    'In 2007 a volcano on Io threw its plume 330 km high.',
  ],
  [
    "Jupiter's magnetic bubble is far wider than the Sun.",
    "Jupiter's magnetic tail reaches all the way to the orbit of Saturn.",
  ],
  [
    'NASA puts the electric current between Io and Jupiter at 3 million amperes.',
    "Where Io's current hits Jupiter, a spot glows in the sky beside the aurora.",
  ],
  [
    'Squeeze the whole Earth to the size of a marble and you get a black hole.',
    'Circle a giant black hole for 6 hours and you age 36 minutes less than your friends.',
  ],
  [
    'The biggest solar flares carry as much energy as a billion hydrogen bombs.',
    'By the time we see a flare on the Sun, it is already 8 minutes old.',
  ],
  [
    "Jupiter's Great Red Spot is a storm wider than Earth, and at least 190 years old.",
    'At the edge of the Great Red Spot the wind blows at about 450 km an hour.',
  ],
]
