/**
 * Times platelet against takumi-js's WebAssembly build. usage: node js/bench/bench.mjs [card] [--samples=30]
 *
 * same images: a warm renderer that has seen the card's images; new images: it hasn't; raw: same
 * images, without PNG encoding; first: a new process with the module compiled, from creating the
 * renderer to the PNG. Milliseconds, medians; the engines take turns so that both see the same noise.
 */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { bundle, hasPlatelet, load } from './engines.mjs'

const WARMUP = 8
const FIRST_SAMPLES = 5

const args = process.argv.slice(2)
const flag = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)

async function timed(render, card, format) {
  const start = performance.now()
  const output = await render(card, format)
  return { ms: performance.now() - start, bytes: output.length }
}

const first = flag('first')
if (first) {
  // A process of its own for one render: `--first=<engine>:<card>`.
  const [engine, name] = first.split(':')
  const { engines, versioned } = await load()
  const card = versioned(0).find((c) => c.name === name)
  const { ms } = await timed((...input) => engines[engine]()(...input), card, 'png')
  console.log(ms)
  process.exit()
}

const samples = Number(flag('samples') ?? 30)
if (!(samples >= 1)) throw new Error('--samples must be at least 1')
const only = args.find((arg) => !arg.startsWith('--'))
const median = (values) => values.sort((a, b) => a - b)[values.length >> 1]
const ms = (value) => value.toFixed(2).padStart(12)

await bundle()
const { engines, versioned } = await load()
const same = versioned(0)
if (!hasPlatelet) console.log('js/platelet.wasm is missing (bun run build:wasm): timing takumi only\n')

const renders = Object.entries(engines).map(([engine, create]) => ({ engine, render: create() }))
let version = 0
console.log(`${'card'.padEnd(12)}${'engine'.padEnd(10)}${['same images', 'new images', 'raw', 'first', 'KB'].map((h) => h.padStart(12)).join('')}`)

for (const [index, card] of same.entries()) {
  if (only && !card.name.includes(only)) continue
  const results = renders.map(({ engine, render }) => ({ engine, render, same: [], fresh: [], raw: [], first: [], bytes: 0, error: null }))
  const each = async (work) => {
    for (const result of results) {
      if (result.error) continue
      try {
        await work(result)
      } catch (error) {
        result.error = error
      }
    }
  }
  for (let i = -WARMUP; i < samples; i++) {
    const fresh = versioned(++version)[index]
    await each(async (result) => {
      const runs = [
        ['same', await timed(result.render, card, 'png')],
        ['raw', await timed(result.render, card, 'raw')],
        ['fresh', await timed(result.render, fresh, 'png')],
      ]
      result.bytes = runs[0][1].bytes
      if (i >= 0) for (const [kind, run] of runs) result[kind].push(run.ms)
    })
  }
  for (let i = 0; i < FIRST_SAMPLES; i++) {
    await each((result) => {
      const output = execFileSync(process.execPath, [fileURLToPath(import.meta.url), `--first=${result.engine}:${card.name}`], { encoding: 'utf8' })
      result.first.push(Number(output))
    })
  }
  for (const r of results) {
    const row = r.error ? `  ${r.error.message}` : [r.same, r.fresh, r.raw, r.first].map((v) => ms(median(v))).join('') + (r.bytes / 1024).toFixed(0).padStart(12)
    console.log(`${card.name.padEnd(12)}${r.engine.padEnd(10)}${row}`)
    if (r.error) process.exitCode = 1
  }
}
