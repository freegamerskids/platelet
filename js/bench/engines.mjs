/** Bundles the cards with both renderers and gives them one interface. */
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../../', import.meta.url))
const bundled = join(tmpdir(), 'platelet-bench', 'entry.mjs')
const wasmFile = join(root, 'js/platelet.wasm')

export const hasPlatelet = existsSync(wasmFile)

/** Imports of `.wasm` files give a `WebAssembly.Module`, as they do in Cloudflare Workers. */
const wasmModules = {
  name: 'wasm-modules',
  setup(builder) {
    builder.onLoad({ filter: /\.wasm$/ }, ({ path }) => ({
      contents: `import { readFileSync } from 'node:fs'; export default new WebAssembly.Module(readFileSync(${JSON.stringify(path)}))`,
      loader: 'js',
    }))
  },
}

/** `workerd` makes takumi-js use its WebAssembly build instead of the native one. */
export const bundle = () =>
  build({
    entryPoints: [join(root, 'js/bench/entry.ts')],
    outfile: bundled,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    jsx: 'automatic',
    conditions: ['workerd', 'worker'],
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [wasmModules],
    logLevel: 'warning',
  })

const file = (path) => new Uint8Array(readFileSync(join(root, 'fixtures', path)))
const covers = [0, 1, 2, 3, 4].map((i) => file(`images/cover${i}.jpg`))
const fonts = [
  { name: 'Inter', data: file('fonts/inter-latin-wght-normal.woff2') },
  { name: 'Inter', data: file('fonts/inter-latin-ext-wght-normal.woff2') },
  { name: 'Anybody', data: file('fonts/anybody-latin-wght-normal.woff2') },
]

/** Loads the last `bundle()`. */
export async function load() {
  const { takumi, Renderer, CARD_CSS, cards } = await import(pathToFileURL(bundled).href)

  /** The cards with their images. Each `version` other than 0 has URLs and bytes of its own. */
  function versioned(version) {
    const src = (i) => `https://x/cover${i}.jpg${version ? `?v=${version}` : ''}`
    const images = covers.map((bytes, i) => {
      if (!version) return { src: src(i), data: bytes }
      // Decoders stop at the end marker, so bytes after it only make the file look new.
      const data = new Uint8Array(bytes.length + 4)
      data.set(bytes)
      new DataView(data.buffer).setUint32(bytes.length, version)
      return { src: src(i), data }
    })
    return cards(src).map((card) => ({ ...card, images: card.covers.map((i) => images[i]) }))
  }

  const engines = {
    /** A function that renders a card, holding whatever the engine keeps between renders. */
    takumi: () => (card, format) =>
      takumi(card.node, {
        width: card.width * card.scale,
        height: card.height * card.scale,
        devicePixelRatio: card.scale,
        format,
        css: CARD_CSS,
        fonts,
        fontFamilies: ['Inter', 'Anybody'],
        images: { sources: card.images, throwOnError: false },
      }),
  }
  if (hasPlatelet) {
    const module = new WebAssembly.Module(readFileSync(wasmFile))
    engines.platelet = () => {
      const renderer = new Renderer(module)
      for (const font of fonts) renderer.addFont(font)
      return (card, format) =>
        renderer.render(card.node, { width: card.width, height: card.height, scale: card.scale, format, css: CARD_CSS, images: card.images })
    }
  }
  return { engines, versioned }
}
