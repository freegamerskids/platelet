# Platelet

Render JSX and CSS to PNG for Open Graph cards, social previews and embeds. Platelet runs layout, text shaping, image decoding and PNG encoding in WebAssembly. No headless browser, native addon, network access or runtime npm dependencies.

```sh
npm install platelet
```

The npm package includes the compiled Wasm. Use an ESM runtime with WebAssembly SIMD and supply your own fonts and images. React is optional: Platelet accepts either JSX elements or plain `{ type, props }` objects.

## Node.js

Save this as `card.mjs` and run `node card.mjs ./Inter.woff2` with a TrueType or TrueType-based WOFF2 font.

```js
import { readFileSync, writeFileSync } from 'node:fs'
import { createRenderer } from 'platelet/node'

const renderer = createRenderer()
renderer.addFont({ name: 'Inter', data: readFileSync(process.argv[2]) })

const card = { type: 'div', props: { className: 'card', children: 'Field recordings' } }
const png = renderer.render(card, {
  width: 1200,
  height: 630,
  css: `.card {
    width: 100%; height: 100%; display: flex; align-items: center;
    justify-content: center; background: #10251c; color: #e8f7c7;
    font-family: Inter; font-size: 80px; font-weight: 700;
  }`,
})
writeFileSync('card.png', png)
```

`createRenderer()` reads the bundled Wasm on first use and reuses the compiled module. Reuse the renderer too: it caches fonts, glyphs and resized images. If you bundle a server app, keep `platelet/node` external so its Wasm stays next to the installed package.

## Cloudflare Workers

Wrangler imports `.wasm` as a compiled module. For this TSX example, configure your JSX runtime and an `ASSETS` binding that serves `/Inter.woff2`.

```tsx
import { Renderer } from 'platelet'
import wasm from 'platelet/platelet.wasm'
import { imageResponse } from 'platelet/response'

const renderer = new Renderer(wasm)
let loaded = false

export default {
  async fetch(request: Request, env: { ASSETS: Fetcher }) {
    if (!loaded) {
      const font = await env.ASSETS.fetch(new URL('/Inter.woff2', request.url))
      if (!font.ok) return new Response('Font unavailable', { status: 503 })
      const data = await font.arrayBuffer()
      if (!loaded) renderer.addFont({ name: 'Inter', data })
      loaded = true
    }
    const title = new URL(request.url).searchParams.get('title') ?? 'Field recordings'
    return imageResponse(renderer, <div className="title">{title}</div>, {
      width: 1200, height: 630,
      css: '.title { width:100%; height:100%; padding:64px; box-sizing:border-box; background:#10251c; color:#e8f7c7; font-family:Inter; font-size:80px }',
      headers: { 'Cache-Control': 'public, max-age=3600' },
    })
  },
}
```

## Browsers

Serve `node_modules/platelet/js/platelet.wasm` as a static asset with MIME type `application/wasm`, or use your bundler's asset URL for `platelet/platelet.wasm`.

```js
import { Renderer } from 'platelet'

const wasm = await WebAssembly.compileStreaming(fetch('/platelet.wasm'))
const renderer = new Renderer(wasm)
```

## Rendering

`renderer.render(node, options)` is synchronous and returns a `Uint8Array`. `imageResponse(renderer, node, options)` from `platelet/response` returns a standard `Response` with `Content-Type: image/png` and accepts `ResponseInit` options.

| Option | Meaning |
| --- | --- |
| `width`, `height` | Required positive dimensions in CSS pixels. |
| `scale` | Output pixels per CSS pixel, default `1`, maximum `16`. The output is limited to 16 million pixels. |
| `format` | `'png'` by default, or `'raw'` for straight-alpha RGBA8. |
| `css` | Replaces the stylesheet for this and subsequent calls. Pass `''` to reset it. |
| `images` | Array of `{ src, data }` for this render. `src` must match the corresponding `<img src>` exactly. |

- **Fonts:** `renderer.addFont({ name, data })` registers a font. Register multiple subsets under the same name. The package does not include a default font or read system fonts.
- **Fallback:** `renderer.missing(node)` lists uncovered characters. `await renderWithFallback(renderer, node, options, loadFonts)` from `platelet` calls your async `loadFonts(characters)` for new missing characters. Return an array of fonts. Loaded fonts persist.
- **Images:** Supply JPEG, PNG, GIF or WebP bytes as `Uint8Array` or `ArrayBuffer`. Only the first animation frame is drawn. Missing or unreadable images are omitted. Do not mutate font or image bytes after passing them in.
- **CSS:** Supports a subset including block, flex and grid layout, absolute positioning, CSS variables, gradients, borders, shadows and clipping. `renderer.setCss(css)` replaces the stylesheet; `renderer.ignored()` reports skipped declarations. `direction: ltr|rtl` is inherited and controls bidi base direction and `start`/`end` alignment.
- **Bidirectional text:** Hebrew and Arabic are supported, including mixed LTR/RTL runs, numbers, punctuation, wrapping and ellipsis. This is bounded implicit bidi support, not full UAX #9: explicit embeddings, overrides and isolates, CSS `unicode-bidi`, and other RTL scripts are rejected with `right_to_left`. Arabic joining data covers U+0600–U+08FF; Arabic fallback shaping, `stch`, and Syriac-specific forms are unsupported.
- **Errors:** Catch `PlateletError` from `platelet` and inspect `error.code`. Inline SVG, raw HTML and async or class components are unsupported. Resolve data before rendering. HTML strings are text, not markup.

## Building from source

Contributors need Node.js with npm, Bun, [Blood](https://github.com/anomalyco/blood) 0.0.19, Clang and `wasm-ld` or Rust's bundled linker. Put `blood` on `PATH`. Use LLVM 23 to match CI. Clang 18 and earlier cannot parse the `getelementptr nuw` instructions Blood emits. If your tools have versioned names, set `BLOOD_CC=clang-23` and `BLOOD_WASM_LD=wasm-ld-23` in your environment.

```sh
bun install --frozen-lockfile
npm run typecheck
npm test
npm run check:package
```

`npm run check:package` builds and packs the release, installs the tarball offline into a temporary project and checks its types, Wasm and PNG output. `npm run compare` renders the sample cards alongside Takumi; `npm run bench` times both Wasm engines in Node.

## Releases

A push to `main` builds and tests the package without publishing. To release, bump `package.json` and publish a GitHub Release tagged `v` plus that exact version, for example `v0.1.1`. The [release workflow](https://github.com/freegamerskids/platelet/blob/main/.github/workflows/publish.yml) publishes the tested tarball to npm with provenance. Mark prereleases as such on GitHub to use the `next` dist-tag instead of `latest`.

The first version must be published by a maintainer. Then configure npm [trusted publishing](https://docs.npmjs.com/trusted-publishers/) for `freegamerskids/platelet`, workflow `publish.yml`, no environment, with direct publishing enabled. No npm token is stored in GitHub.

## License

MIT. The package includes Blood's license and third-party notices under `licenses/blood/`. The repository's Inter and Anybody test fonts are distributed under the SIL Open Font License and are not shipped in the npm package.
