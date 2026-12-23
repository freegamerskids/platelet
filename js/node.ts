import { readFileSync } from 'node:fs'
import { Renderer } from './index.js'

let compiled: WebAssembly.Module | undefined

/** Load the packaged Wasm once per process. Each renderer has its own fonts, stylesheet and caches. */
export function createRenderer(): Renderer {
  compiled ??= new WebAssembly.Module(readFileSync(new URL('../js/platelet.wasm', import.meta.url)))
  return new Renderer(compiled)
}
