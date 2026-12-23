/**
 * Renders the cards with both engines and shows where they differ. usage: node js/bench/compare.mjs [card]
 *
 * Writes <card>-takumi.png, <card>-platelet.png and <card>-diff.png (differences times 8) to
 * /tmp/platelet-compare. Differences are 0 to 255, over red, green, blue (premultiplied) and alpha.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { bundle, hasPlatelet, load } from './engines.mjs'
import { decodePng, encodePng } from './png.mjs'

const OUT = '/tmp/platelet-compare'
const AMPLIFY = 8

/** Premultiplied, since the color of a transparent pixel doesn't show. */
function difference(a, b) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`sizes differ: ${a.width}×${a.height} and ${b.width}×${b.height}`)
  const pixels = a.width * a.height
  const image = new Uint8Array(pixels * 3)
  let sum = 0
  let max = 0
  for (let i = 0; i < pixels; i++) {
    const alphaA = a.rgba[i * 4 + 3]
    const alphaB = b.rgba[i * 4 + 3]
    const alpha = Math.abs(alphaA - alphaB)
    sum += alpha
    max = Math.max(max, alpha)
    for (let c = 0; c < 3; c++) {
      const d = Math.abs((a.rgba[i * 4 + c] * alphaA - b.rgba[i * 4 + c] * alphaB) / 255)
      sum += d
      max = Math.max(max, d)
      image[i * 3 + c] = Math.min(255, Math.max(d, alpha) * AMPLIFY)
    }
  }
  return { image, mean: sum / (pixels * 4), max }
}

await bundle()
const { engines, versioned } = await load()
mkdirSync(OUT, { recursive: true })
if (!hasPlatelet) console.log('js/platelet.wasm is missing (bun run build:wasm): writing takumi only')

const takumi = engines.takumi()
const platelet = engines.platelet?.()
const only = process.argv[2]
for (const card of versioned(0)) {
  if (only && !card.name.includes(only)) continue
  const expected = await takumi(card, 'png')
  writeFileSync(`${OUT}/${card.name}-takumi.png`, expected)
  if (!platelet) continue
  try {
    const actual = platelet(card, 'png')
    writeFileSync(`${OUT}/${card.name}-platelet.png`, actual)
    const a = decodePng(expected)
    const { image, mean, max } = difference(a, decodePng(actual))
    writeFileSync(`${OUT}/${card.name}-diff.png`, encodePng(a.width, a.height, image))
    console.log(`${card.name.padEnd(12)} mean ${mean.toFixed(3).padStart(8)}  max ${max.toFixed(0).padStart(4)}`)
  } catch (error) {
    console.log(`${card.name.padEnd(12)} ${error.message}`)
    process.exitCode = 1
  }
}
console.log(OUT)
