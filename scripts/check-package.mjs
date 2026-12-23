// Exercise what users actually install, outside the project and without install scripts or network.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'platelet-consumer-'))
const run = (cmd, args, cwd = dir) => execFileSync(cmd, args, { cwd, stdio: 'inherit' })
try {
  const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const archive = resolve(`${name}-${version}.tgz`)
  run('npm', ['pack', '--silent'], process.cwd())
  writeFileSync(join(dir, 'package.json'), '{"private":true,"type":"module"}')
  run('npm', ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', archive])
  const pkg = join(dir, 'node_modules', name)
  const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'))
  assert.deepEqual(Object.keys(manifest.dependencies ?? {}), [])
  for (const file of ['README.md', 'LICENSE', 'licenses/blood/LICENSE', 'licenses/blood/THIRD-PARTY-NOTICES.md', 'licenses/blood/UNICODE-LICENSE.txt']) {
    assert.ok(readFileSync(join(pkg, file)).length > 0, `missing ${file}`)
  }
  writeFileSync(join(dir, 'worker.mts'), `
    import { Renderer, type JsxNode } from 'platelet'
    import { createRenderer } from 'platelet/node'
    import { imageResponse } from 'platelet/response'
    import wasm from 'platelet/platelet.wasm'
    const node: JsxNode = { type: 'div', props: { children: 'Hello' } }
    const renderer: Renderer = createRenderer()
    const raw: Uint8Array = renderer.render(node, { width: 20, height: 10, format: 'raw' })
    const response: Response = imageResponse(new Renderer(wasm), node, { width: 20, height: 10 })
  `)
  run(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--strict', '--module', 'nodenext', '--noEmit', 'worker.mts'])
  writeFileSync(join(dir, 'render.mjs'), `
    import assert from 'node:assert/strict'
    import { readFileSync } from 'node:fs'
    import { Renderer } from 'platelet'
    import { createRenderer } from 'platelet/node'
    import { imageResponse } from 'platelet/response'
    const card = { type: 'div', props: { style: { background: '#123456', width: 24, height: 12 } } }
    const options = { width: 24, height: 12, scale: 2 }
    const node = createRenderer()
    const raw = node.render(card, { ...options, format: 'raw' })
    assert.deepEqual([...raw.slice(0, 4)], [18, 52, 86, 255])
    const module = new WebAssembly.Module(readFileSync(new URL(import.meta.resolve('platelet/platelet.wasm'))))
    const response = imageResponse(new Renderer(module), card, options)
    assert.equal(response.headers.get('content-type'), 'image/png')
    const png = Buffer.from(await response.arrayBuffer())
    assert.equal(png.readUInt32BE(16), 48)
    assert.equal(png.readUInt32BE(20), 24)
    assert.ok(png.equals(node.render(card, options)))
  `)
  run(process.execPath, ['render.mjs'])
  console.log(`Verified ${archive}`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
