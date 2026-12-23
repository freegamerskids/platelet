import { PlateletError } from './errors.js'
import { TreeEncoder, type JsxNode } from './tree.js'

export { PlateletError, type PlateletErrorCode } from './errors.js'
export type { JsxElement, JsxNode } from './tree.js'

export interface Font {
  /** The `font-family` it answers to; the file's own name when left out. */
  name?: string
  /** WOFF2 or TrueType. The renderer keeps it: don't change the bytes afterwards. */
  data: Uint8Array | ArrayBuffer
}

export interface ImageSource {
  /** Exactly the `src` of the `<img>`. */
  src: string
  /** The image file. The renderer keeps it: don't change the bytes afterwards. */
  data: Uint8Array | ArrayBuffer
}

export interface RenderOptions {
  /** CSS pixels. */
  width: number
  height: number
  /** Output pixels per CSS pixel; 1 by default. */
  scale?: number
  /** Same as calling `setCss` first: it stays for later renders. */
  css?: string
  /**
   * Bytes of the images the node shows. Nothing is fetched, and an image that isn't here or can't
   * be decoded is left out. The renderer remembers recent ones, so repeating them is cheap.
   */
  images?: readonly ImageSource[]
  /** `raw` is RGBA with straight alpha, four bytes per pixel. */
  format?: 'png' | 'raw'
}

interface Exports {
  memory: WebAssembly.Memory
  blood_alloc(length: number, align: number): number
  blood_free(pointer: number, length: number): void
  platelet_new(): bigint
  platelet_font(handle: bigint, family: number, familyLength: number, data: number, dataLength: number): number
  platelet_sheet(handle: bigint, css: number, cssLength: number): number
  platelet_ignored(handle: bigint): number
  platelet_image(handle: bigint, src: number, srcLength: number, data: number, dataLength: number): number
  platelet_clear_images(handle: bigint): void
  platelet_missing(handle: bigint, tree: number, treeLength: number): number
  platelet_render(handle: bigint, tree: number, treeLength: number, width: number, height: number, scale: number, format: number): number
  platelet_output_len(handle: bigint): number
  platelet_output(handle: bigint, out: number, outLength: number): void
}

/** A running instance, and the images it has. */
interface Live {
  wasm: Exports
  handle: bigint
  images: Map<string, Uint8Array>
  imageBytes: number
}

// Past either limit the instance forgets its images, so a server showing ever new ones stays small.
const MAX_IMAGES = 32
const MAX_IMAGE_BYTES = 8 << 20

const utf8 = new TextEncoder()

/**
 * Renders JSX to images. Keep one per isolate or process: fonts, the stylesheet and images stay
 * loaded between renders.
 *
 * If the WebAssembly module crashes, that call throws a `trap` error and the next one starts a new
 * instance with the same fonts and stylesheet. That needs a module; a renderer made from an
 * instance can't be used after a crash.
 */
export class Renderer {
  #source: WebAssembly.Module | WebAssembly.Instance | null
  #live: Live | null = null
  #fonts: { name: Uint8Array; data: Uint8Array }[] = []
  #css = ''
  #tree = new TreeEncoder()

  constructor(module: WebAssembly.Module | WebAssembly.Instance) {
    this.#source = module
  }

  /** Adds a font. Several files can share a name, like the subsets of a web font. */
  addFont(font: Font): void {
    const entry = { name: utf8.encode(font.name ?? ''), data: bytesOf(font.data) }
    this.#run((live) => sendFont(live, entry))
    this.#fonts.push(entry)
  }

  /** Replaces the stylesheet. Does nothing when `css` is the current one. */
  setCss(css: string): void {
    if (css === this.#css) return
    this.#run((live) => sendCss(live, css))
    this.#css = css
  }

  /** The stylesheet's declarations that the renderer doesn't support and skipped. */
  ignored(): string[] {
    const text = this.#run((live) => new TextDecoder().decode(takeOutput(live, live.wasm.platelet_ignored(live.handle) >>> 0)))
    return text === '' ? [] : text.split('\n')
  }

  /** The characters of `node` that no added font has. */
  missing(node: JsxNode): string[] {
    const size = this.#tree.encode(node)
    const found = this.#run((live) => {
      const length = this.#withTree(live, size, (tree) => live.wasm.platelet_missing(live.handle, tree, size) >>> 0)
      if (length === 0xffffffff) throw new PlateletError('invalid_node', 'the module rejected the tree while checking font coverage')
      return takeOutput(live, length)
    })
    const view = new DataView(found.buffer)
    const characters: string[] = []
    for (let at = 0; at + 4 <= found.length; at += 4) characters.push(String.fromCodePoint(view.getUint32(at, true)))
    return characters
  }

  render(node: JsxNode, options: RenderOptions): Uint8Array<ArrayBuffer> {
    const scale = options.scale ?? 1
    const width = devicePixels('width', options.width, scale)
    const height = devicePixels('height', options.height, scale)
    const format = options.format === 'raw' ? 1 : 0
    const images = new Map<string, Uint8Array>()
    if (options.images) for (const image of options.images) images.set(image.src, bytesOf(image.data))
    if (options.css !== undefined) this.setCss(options.css)
    const size = this.#tree.encode(node, images)
    return this.#run((live) => {
      sendImages(live, images)
      const status = this.#withTree(live, size, (tree) => live.wasm.platelet_render(live.handle, tree, size, width, height, scale, format))
      if (status !== 0) throw renderError(status, width, height)
      return takeOutput(live, live.wasm.platelet_output_len(live.handle) >>> 0)
    })
  }

  /** Calls `use` with the encoded tree in the instance's memory. */
  #withTree({ wasm }: Live, size: number, use: (tree: number) => number): number {
    const tree = allocate(wasm, size)
    this.#tree.copyTo(new Uint8Array(wasm.memory.buffer, tree, size))
    const result = use(tree)
    release(wasm, tree, size)
    return result
  }

  /** Runs calls into the module. Anything but a `PlateletError` is a crash that leaves its memory unusable. */
  #run<T>(work: (live: Live) => T): T {
    try {
      return work((this.#live ??= this.#start()))
    } catch (error) {
      if (error instanceof PlateletError) throw error
      this.#live = null
      throw new PlateletError('trap', `the WebAssembly module crashed: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
    }
  }

  #start(): Live {
    const source = this.#source
    if (source === null) throw new PlateletError('dead', 'this renderer crashed: make a new one, from a WebAssembly.Module so that it can restart itself')
    let instance: WebAssembly.Instance
    if ('exports' in source) {
      instance = source
      this.#source = null
    } else {
      instance = new WebAssembly.Instance(source, {})
    }
    const wasm = instance.exports as unknown as Exports
    const live: Live = { wasm, handle: wasm.platelet_new(), images: new Map(), imageBytes: 0 }
    for (const font of this.#fonts) sendFont(live, font)
    if (this.#css !== '') sendCss(live, this.#css)
    return live
  }
}

/** Characters each renderer already asked fallback fonts for, so ones that no font has aren't loaded every time. */
const asked = new WeakMap<Renderer, Set<string>>()

/**
 * Like `renderer.render`, but first loads fonts for the characters that no font has. The loaded
 * fonts stay in the renderer, and it asks for each character once.
 */
export async function renderWithFallback(
  renderer: Renderer,
  node: JsxNode,
  options: RenderOptions,
  loadFonts: (characters: string[]) => Promise<Font[]>,
): Promise<Uint8Array<ArrayBuffer>> {
  let done = asked.get(renderer)
  if (done === undefined) asked.set(renderer, (done = new Set()))
  const known = done
  const wanted = () => renderer.missing(node).filter((character) => !known.has(character))
  const characters = wanted()
  if (characters.length > 0) {
    const fonts = await loadFonts(characters)
    // Another render may have loaded the same ones meanwhile.
    if (wanted().length > 0) {
      for (const font of fonts) renderer.addFont(font)
      for (const character of characters) known.add(character)
    }
  }
  return renderer.render(node, options)
}

const bytesOf = (data: Uint8Array | ArrayBuffer) => (data instanceof Uint8Array ? data : new Uint8Array(data))

function devicePixels(name: string, length: number, scale: number): number {
  const pixels = Math.round(length * scale)
  if (!(length > 0 && scale > 0 && pixels > 0 && pixels < Infinity)) {
    throw new PlateletError('invalid_size', `${name} ${length} at scale ${scale} isn't a size an image can have`)
  }
  // Larger numbers would wrap around on their way into the module.
  if (pixels > 0xffffffff) throw new PlateletError('too_large', `${name} is ${pixels} pixels`)
  return pixels
}

/** Allocates in the module, which may detach views of its memory. An empty allocation still needs a valid pointer. */
function allocate(wasm: Exports, length: number): number {
  const pointer = wasm.blood_alloc(Math.max(length, 1), 16) >>> 0
  if (pointer === 0) throw new Error('out of memory')
  return pointer
}

const release = (wasm: Exports, pointer: number, length: number) => wasm.blood_free(pointer, Math.max(length, 1))

function send(wasm: Exports, bytes: Uint8Array): number {
  const pointer = allocate(wasm, bytes.length)
  new Uint8Array(wasm.memory.buffer, pointer, bytes.length).set(bytes)
  return pointer
}

function takeOutput({ wasm, handle }: Live, length: number): Uint8Array<ArrayBuffer> {
  const pointer = allocate(wasm, length)
  wasm.platelet_output(handle, pointer, length)
  const bytes = new Uint8Array(length)
  bytes.set(new Uint8Array(wasm.memory.buffer, pointer, length))
  release(wasm, pointer, length)
  return bytes
}

function sendFont({ wasm, handle }: Live, font: { name: Uint8Array; data: Uint8Array }): void {
  const name = send(wasm, font.name)
  const data = send(wasm, font.data)
  const status = wasm.platelet_font(handle, name, font.name.length, data, font.data.length)
  release(wasm, data, font.data.length)
  release(wasm, name, font.name.length)
  if (status === 0) return
  const label = font.name.length > 0 ? `font "${new TextDecoder().decode(font.name)}"` : 'font'
  if (status === 1) throw new PlateletError('malformed_font', `${label} is malformed`)
  if (status === 2) throw new PlateletError('unsupported_font', `${label} is in a format that isn't supported`)
  throw new PlateletError('internal', `${label}: unknown status ${status}`)
}

function sendCss({ wasm, handle }: Live, css: string): void {
  const bytes = utf8.encode(css)
  const pointer = send(wasm, bytes)
  const status = wasm.platelet_sheet(handle, pointer, bytes.length)
  release(wasm, pointer, bytes.length)
  if (status !== 0) throw new PlateletError('internal', `stylesheet: unknown status ${status}`)
}

function sendImages(live: Live, images: ReadonlyMap<string, Uint8Array>): void {
  if (!images.size) return
  const { wasm, handle } = live
  let count = live.images.size
  let bytes = live.imageBytes
  for (const [src, data] of images) {
    const old = live.images.get(src)
    if (!old) count++
    bytes += data.length - (old?.length ?? 0)
  }
  if (count > MAX_IMAGES || bytes > MAX_IMAGE_BYTES) {
    wasm.platelet_clear_images(handle)
    live.images.clear()
    live.imageBytes = 0
  }
  for (const [name, bytes] of images) {
    const old = live.images.get(name)
    if (sameBytes(old, bytes)) continue
    const srcBytes = utf8.encode(name)
    const src = send(wasm, srcBytes)
    const data = send(wasm, bytes)
    wasm.platelet_image(handle, src, srcBytes.length, data, bytes.length)
    release(wasm, data, bytes.length)
    release(wasm, src, srcBytes.length)
    live.imageBytes += bytes.length - (old?.length ?? 0)
    live.images.set(name, bytes)
  }
}

/** Whether the instance has these bytes. The same file is often loaded anew for each request, and comparing is cheaper than decoding. */
function sameBytes(known: Uint8Array | undefined, data: Uint8Array): boolean {
  if (known === undefined || known.length !== data.length) return false
  if (known.buffer === data.buffer && known.byteOffset === data.byteOffset) return true
  for (let i = 0; i < data.length; i++) if (known[i] !== data[i]) return false
  return true
}

function renderError(status: number, width: number, height: number): PlateletError {
  if (status === 1) return new PlateletError('invalid_node', 'the module rejected the tree: it has more nodes than allowed')
  if (status === 2) return new PlateletError('too_large', `${width}×${height} pixels is too large`)
  if (status === 3) return new PlateletError('right_to_left', 'the text uses explicit bidi controls or an unsupported RTL script')
  return new PlateletError('internal', `render: unknown status ${status}`)
}
