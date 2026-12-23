# platelet

Renders HTML/CSS cards (Open Graph images, embeds) to PNG, in Blood compiled to WebAssembly. Goal: visibly the
same cards as Takumi and Chrome, several times faster, for Cloudflare Workers.

## Layout

One package per folder in `pkg/`; the types and signatures at the top of each package are the contract between them.

| Package | Does | Uses |
|---|---|---|
| `base` | geometry, colors, text styles | |
| `font` | WOFF2, tables, variations, outlines, shaping | `base`, Blood's `brotli` |
| `text` | font fallback, line breaking, glyph positions | `base`, `font` |
| `css` | wire tree, stylesheet, cascade | `base` |
| `layout` | block, flex, grid, inline, absolute | `base`, `css`, `text` |
| `raster` | anti-aliased drawing | `base` |
| `png` | encoding | |
| `picture` | decodes and resizes images | Blood's `image` |
| `platelet` | paints a layout; WebAssembly exports | all |
| `js/` | the npm package: JSX to wire tree, loading, `render()`, `ImageResponse` | |

Data flow: JSX → wire tree (`css.Tree`) → styles → layout → canvas → PNG.

## Rules

- Never trap on input: fonts, images, CSS and trees are untrusted. Bounds, overflow and division are checked in
  Blood and a trap kills the WebAssembly instance. Clamp, or fail with the package's error.
- Correct first, but shape data for speed: flat `Vec`s and indexes, no `Map` or allocation per glyph, node or pixel
  in hot loops, no work done twice. Speed is measured in V8 (`--target wasm32-unknown-unknown --release --opt 3`).
- No capabilities, no FFI (only `platelet` exports), no module globals (Blood has none).
- Docs: `///` on every `pub` item and on anything not obvious. Say why, not what. No narration, no TODOs.
- Tests: `*_tests.blood` beside the code. Test behavior with real expected values from a reference (fontTools,
  HarfBuzz, Chrome's CSS rules, Pillow), not the implementation's own output.
- Don't change another package's public types or signatures. Adding to your own package is fine.

## Blood, the parts that surprise

Read the skill first: `~/.blood/toolchains/*/share/skill/SKILL.md`, then its `references/`. `blood guide <topic>`,
`blood map std.simd.u8x16`, `blood show <symbol>` answer most API questions. `export PATH="$HOME/.blood/bin:$PATH"`.

- Integer `+ - *`, shifts and conversions trap on overflow. `@overflow(wrap)` on a function turns that off for it.
- Read parameters borrow; `mut x` at the declaration and the call; `move x` to give away. No `/* */` comments.
- No closures in variables, no operator overloading for your own types, no imports: write `base.Rect`.
- `v.view_of()` gives `[T]`, `v.view_of_mut()` gives a `mut` slice to store in a `let` first, then pass `mut name`.
- Structs aren't implicitly copied without `@derive(Copy)`; `Vec.get` clones, `v[i]` borrows.
- `f32` math: `.floor()`, `.ceil()`, `.sqrt()`, `.abs()`; `std.num.min<T>`/`max<T>` for integers, `std.f32.min`/`max`.
- SIMD: `std.simd.u8x16`, `i16x8`, `i32x4`, `f32x4`, …; the target is wasm SIMD128, so stay at 128 bits.
- `blood test` in a package folder checks and tests it. If an error is in another package's files, its author is in
  the middle of an edit: wait a moment and retry; never fix it for them.
