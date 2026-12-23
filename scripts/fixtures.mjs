// CHROME=/path/to/chrome-headless-shell node scripts/fixtures.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
const out = new URL('../node_modules/.cache/platelet-fixtures.mjs', import.meta.url).pathname
await build({
  stdin: { contents: "export { encode, readWire } from './js/tests/wire.ts'; export { cards, CARD_CSS } from './js/bench/cards.tsx'", resolveDir: new URL('..', import.meta.url).pathname },
  outfile: out, bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
})
const { encode, readWire, cards, CARD_CSS } = await import(out)
const file = (name) => new URL(`../fixtures/${name}`, import.meta.url)
const inputs = cards((i) => `https://x/cover${i}.jpg`).map(({ name, node, width, height }) => ({
  name, width, height, wire: encode(node),
}))

// Use an isolated browser profile at 100% zoom. Build the DOM from the same wire data as Blood,
// including the exact text nodes (no whitespace from HTML formatting).
// For overlapping unicode ranges CSS tries the last face first; Platelet tries the first.
const faces = ['inter-latin-ext', 'inter-latin', 'anybody-latin'].map((name) =>
  `@font-face{font-family:${name.split('-')[0]};src:url("${file(`fonts/${name}-wght-normal.woff2`)}");font-weight:100 900}`,
)
const page = `<!doctype html><meta charset="utf-8"><style>${faces.join('')}
body{margin:0}${CARD_CSS}</style><body><script>
const cards = ${JSON.stringify(inputs.map(({ wire, ...size }) => ({ ...size, tree: readWire(wire) }))).replaceAll('<', '\\u003c')}
function build({text, tag, children, src, ...attrs}) {
  if (text !== undefined) return document.createTextNode(text)
  const el = document.createElement(tag)
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v)
  if (src) el.src = src.replace('https://x/', '${file('images/')}')
  if (children) el.append(...children.map(build))
  return el
}
for (const card of cards) {
  const root = document.createElement('div')
  root.style.cssText = 'position:absolute;inset:0;width:'+card.width+'px;height:'+card.height+'px'
  root.append(build(card.tree))
  document.body.append(root)
  card.root = root
}
onload = async () => {
  document.body.offsetWidth
  await document.fonts.ready
  if ([...document.fonts].some(f => f.status === 'error')) throw Error('font load failed')
  if ([...document.images].some(img => !img.naturalWidth)) throw Error('image load failed')
  const results = {}
  for (const {name, root} of cards) {
    results[name] = [...root.querySelectorAll('*')].map(e => {
      const {x,y,width,height} = e.getBoundingClientRect()
      return [x,y,width,height].join(' ')
    })
  }
  document.body.innerHTML = '<pre>'+JSON.stringify(results)+'</pre>'
}
</script></body>`
const dir = mkdtempSync(join(tmpdir(), 'platelet-layout-'))
try {
  const html = join(dir, 'cards.html')
  writeFileSync(html, page)
  const dom = execFileSync(process.env.CHROME || 'chromium', [
    '--headless', '--disable-gpu', '--allow-file-access-from-files', `--user-data-dir=${dir}`,
    '--force-device-scale-factor=1', '--virtual-time-budget=10000', '--dump-dom', pathToFileURL(html).href,
  ], { encoding: 'utf8' })
  const boxes = JSON.parse(dom.match(/<pre>(\{.*\})<\/pre>/)?.[1] ?? 'null')
  if (!boxes) throw Error('Chromium did not return layout measurements')
  writeFileSync(file('cards/cards.css'), CARD_CSS)
  for (const { name, wire } of inputs) {
    writeFileSync(file(`cards/${name}.tree`), wire)
    writeFileSync(file(`chromium/${name}.boxes`), boxes[name].join('\n') + '\n')
    console.log(name, boxes[name].length, 'elements')
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
