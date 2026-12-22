import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const read = (f) => readFileSync(f, 'utf8')
const font = (name, w) =>
  readFileSync(
    'node_modules/@fontsource/' + name + '/files/' + name + '-latin-' + w + '-normal.woff2'
  ).toString('base64')
const test = process.argv.includes('--test')
// Only compact our GLSL. Preserve all line breaks (especially #include),
// interpolation and inline spacing used by material hooks.
const shaders = {
  name: 'shaders',
  setup(api) {
    api.onLoad({ filter: /[/\\]src[/\\][^/\\]+\.js$/ }, ({ path }) => {
      if (path.includes('node_modules')) return
      const contents = read(path).replace(/`(?:\\.|[^`\\])*`/gs, (chunk) => {
        if (
          !/\b(?:gl_Position|gl_FragColor|(?:varying|uniform)\s+\w+|(?:texture2D|vec[234])\s*\(|vec[234]\s+\w+)/.test(
            chunk
          )
        )
          return chunk
        return chunk.replace(/^[ \t]+/gm, '').replace(/(?:^|[ \t]+)\/\/[^\n`$]*(?=\n|`)/gm, '')
      })
      return { contents }
    })
  },
}
const game = (
  await build({
    entryPoints: ['src/main.js'],
    bundle: true,
    write: false,
    minify: !test,
    plugins: [shaders],
    define: { __TEST__: String(test) },
    target: 'es2022',
    legalComments: 'none',
  })
).outputFiles[0].text
const css = read('style.css')
  .replace('/*RALLY*/', font('russo-one', 400))
  .replace('/*TEXT*/', font('nunito-sans', 800))
let html = read('index.html')
  .replace('/*STYLE*/', () => css)
  .replace('/*GAME*/', () => game)
const licenses = ['three', '@fontsource/nunito-sans', '@fontsource/russo-one'].map((n) =>
  read('node_modules/' + n + '/LICENSE')
)
html += '\n<!--\n' + licenses.join('\n').replaceAll('--', '- -') + '\n-->'
mkdirSync('dist', { recursive: true })
writeFileSync(test ? 'playtest.html' : 'dist/Io.html', html)
