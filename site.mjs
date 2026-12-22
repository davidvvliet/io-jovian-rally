// The web page around the built game: the same file, plus what a link preview needs
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const url = 'https://davidvvliet.github.io/io-jovian-rally/'
const about =
  'A free kart racer on the moons of Jupiter, in your browser. Volcanoes on Io, the ocean of Europa, a suburb inside a space station. Six karts, eight tracks, seven power-ups.'
const tags = `
<meta name="description" content="${about}">
<meta property="og:title" content="Io: Jovian Rally">
<meta property="og:description" content="${about}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}title.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23d9a25f'/%3E%3Cpath d='M2 12h28M1 18h30M4 24h24' stroke='%23874a24' stroke-width='3'/%3E%3Ccircle cx='21' cy='19' r='4' fill='%23b8391c'/%3E%3C/svg%3E">`
const page = readFileSync('dist/Io.html', 'utf8')
const at = page.indexOf('</title>') + '</title>'.length
if (at < 8) throw new Error('no title in the built page')
mkdirSync('site', { recursive: true })
writeFileSync('site/index.html', page.slice(0, at) + tags + page.slice(at))
cpSync('docs/title.jpg', 'site/title.jpg')
