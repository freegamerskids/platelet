import { afterEach, describe, expect, test } from 'bun:test'
import { PlateletError, Renderer, renderWithFallback, type RenderOptions } from '../index.ts'
import { imageResponse } from '../response.ts'
import { readWire } from './wire.ts'

/** The smallest valid module: only a key to construct instances with. */
const MODULE = new WebAssembly.Module(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]))
const SIZE: RenderOptions = { width: 10, height: 5 }
const PNG = [1, 2, 3, 4, 5]

/** Behaves like the module towards the glue. Its memory grows on every allocation, so stale views fail. */
class FakeInstance {
  calls: string[] = []
  allocations = new Map<number, number>()
  glyphs = 'abcdefghijklmnopqrstuvwxyz '
  output = new Uint8Array()
  status = { font: 0, render: 0 }
  crash = ''
  lastTree: unknown
  exports: WebAssembly.Exports

  constructor() {
    const memory = new WebAssembly.Memory({ initial: 1 })
    const read = (pointer: number, length: number) => {
      if (this.allocations.get(pointer) !== Math.max(length, 1)) throw new Error(`${pointer}+${length} was not allocated`)
      return new Uint8Array(memory.buffer, pointer, length).slice()
    }
    const text = (pointer: number, length: number) => new TextDecoder().decode(read(pointer, length))
    const call = (name: string, line = name) => {
      this.calls.push(line)
      if (this.crash === name) throw new WebAssembly.RuntimeError('unreachable')
    }
    this.exports = {
      memory,
      blood_alloc: (length: number) => {
        const pointer = memory.grow(Math.ceil(length / 65536)) * 65536
        this.allocations.set(pointer, length)
        return pointer
      },
      blood_free: (pointer: number, length: number) => {
        if (this.allocations.get(pointer) !== length) throw new Error(`free(${pointer}, ${length}) does not match its allocation`)
        this.allocations.delete(pointer)
      },
      platelet_new: () => 7n,
      platelet_font: (_: bigint, name: number, nameLength: number, data: number, length: number) => {
        const bytes = read(data, length)
        call('font', `font ${text(name, nameLength)}:${bytes}`)
        if (this.status.font === 0) this.glyphs += String.fromCodePoint(...bytes)
        return this.status.font
      },
      platelet_sheet: (_: bigint, css: number, length: number) => (call('sheet', `sheet ${text(css, length)}`), 0),
      platelet_ignored: () => (this.output = new TextEncoder().encode('zoom:2\ncursor:pointer')).length,
      platelet_image: (_: bigint, src: number, srcLength: number, data: number, length: number) => (
        call('image', `image ${text(src, srcLength)}:${read(data, length).subarray(0, 4)}`), 0
      ),
      platelet_clear_images: () => call('clear'),
      platelet_missing: (_: bigint, tree: number, length: number) => {
        const wanted = JSON.stringify(readWire(read(tree, length))).match(/"text":"([^"]*)"/)?.[1] ?? ''
        const codes = [...wanted].filter((c) => !this.glyphs.includes(c)).map((c) => c.codePointAt(0)!)
        this.output = new Uint8Array(new Uint32Array(codes).buffer)
        return this.output.length
      },
      platelet_render: (_: bigint, tree: number, length: number, ...size: number[]) => {
        this.lastTree = readWire(read(tree, length))
        call('render', `render ${size.join(' ')}`)
        this.output = new Uint8Array(PNG)
        return this.status.render
      },
      platelet_output_len: () => this.output.length,
      platelet_output: (_: bigint, out: number, length: number) => {
        read(out, length)
        new Uint8Array(memory.buffer, out, length).set(this.output)
      },
    }
  }

  takeCalls = () => this.calls.splice(0)
}

const fakeRenderer = () => {
  const fake = new FakeInstance()
  return { fake, renderer: new Renderer(fake as unknown as WebAssembly.Instance) }
}

const codeOf = (work: () => unknown) => {
  try {
    work()
  } catch (error) {
    if (error instanceof PlateletError) return error.code
    throw error
  }
  return 'no error'
}

const image = (src: string, ...bytes: number[]) => ({ src, data: new Uint8Array(bytes) })

describe('render', () => {
  test('sends device pixels, scale and format, and returns the output', () => {
    const { fake, renderer } = fakeRenderer()
    expect([...renderer.render(<p>hi</p>, { width: 400, height: 120.5, scale: 2 })]).toEqual(PNG)
    renderer.render(<p>hi</p>, { ...SIZE, format: 'raw' })
    expect(fake.takeCalls()).toEqual(['render 800 241 2 0', 'render 10 5 1 1'])
    expect(fake.lastTree).toEqual({ tag: 'p', children: [{ text: 'hi' }] })
    expect(fake.allocations.size).toBe(0)
  })

  test.each([
    [{ width: 0, height: 5 }, 'invalid_size'],
    [{ width: 10, height: NaN }, 'invalid_size'],
    [{ width: 10, height: 5, scale: -1 }, 'invalid_size'],
    [{ width: -10, height: 5, scale: -1 }, 'invalid_size'],
    [{ width: Infinity, height: 5 }, 'invalid_size'],
    [{ width: 2 ** 32 + 1, height: 5 }, 'too_large'],
  ])('rejects %p', (size, code) => {
    const { fake, renderer } = fakeRenderer()
    expect(codeOf(() => renderer.render(<p />, size))).toBe(code)
    expect(fake.calls).toEqual([])
  })

  test.each([
    [1, 'invalid_node'],
    [2, 'too_large'],
    [3, 'right_to_left'],
    [9, 'internal'],
  ])('status %i is the error %s, and the renderer stays usable', (status, code) => {
    const { fake, renderer } = fakeRenderer()
    fake.status.render = status
    expect(codeOf(() => renderer.render(<p />, SIZE))).toBe(code)
    fake.status.render = 0
    expect([...renderer.render(<p />, SIZE)]).toEqual(PNG)
    expect(fake.allocations.size).toBe(0)
  })
})

describe('fonts and stylesheet', () => {
  test('fonts are sent with their name, or an empty one', () => {
    const { fake, renderer } = fakeRenderer()
    renderer.addFont({ name: 'Inter', data: new Uint8Array([65]) })
    renderer.addFont({ data: new Uint8Array([66]).buffer })
    expect(fake.takeCalls()).toEqual(['font Inter:65', 'font :66'])
  })

  test('font errors', () => {
    const { fake, renderer } = fakeRenderer()
    fake.status.font = 1
    expect(codeOf(() => renderer.addFont({ data: new Uint8Array(3) }))).toBe('malformed_font')
    fake.status.font = 2
    expect(codeOf(() => renderer.addFont({ data: new Uint8Array(3) }))).toBe('unsupported_font')
  })

  test('only a changed stylesheet is sent', () => {
    const { fake, renderer } = fakeRenderer()
    renderer.setCss('')
    renderer.setCss('p{}')
    renderer.render(<p />, { ...SIZE, css: 'p{}' })
    renderer.render(<p />, { ...SIZE, css: '' })
    expect(fake.takeCalls()).toEqual(['sheet p{}', 'render 10 5 1 0', 'sheet ', 'render 10 5 1 0'])
  })

  test('ignored declarations', () => {
    expect(fakeRenderer().renderer.ignored()).toEqual(['zoom:2', 'cursor:pointer'])
  })
})

describe('images', () => {
  test('are sent when new or changed', () => {
    const { fake, renderer } = fakeRenderer()
    const sent = (...images: { src: string; data: Uint8Array }[]) => {
      renderer.render(<p />, { ...SIZE, images })
      return fake.takeCalls().filter((call) => !call.startsWith('render'))
    }
    expect(sent(image('a', 1, 2), image('b', 3))).toEqual(['image a:1,2', 'image b:3'])
    expect(sent(image('a', 1, 2), image('b', 3))).toEqual([])
    expect(sent(image('a', 1, 9), image('b', 3))).toEqual(['image a:1,9'])
  })

  test('past the limit the old ones are dropped, never one of this render', () => {
    const { fake, renderer } = fakeRenderer()
    const kept = { src: 'kept', data: new Uint8Array(5 << 20).fill(1) }
    renderer.render(<p />, { ...SIZE, images: [kept] })
    fake.takeCalls()
    renderer.render(<p />, { ...SIZE, images: [kept, { src: 'new', data: new Uint8Array(4 << 20).fill(2) }] })
    expect(fake.takeCalls()).toEqual(['clear', 'image kept:1,1,1,1', 'image new:2,2,2,2', 'render 10 5 1 0'])
  })
})

describe('after a crash', () => {
  const RealInstance = WebAssembly.Instance
  afterEach(() => {
    WebAssembly.Instance = RealInstance
  })

  test('a new instance gets the fonts, stylesheet and images', () => {
    const fakes: FakeInstance[] = []
    WebAssembly.Instance = class extends FakeInstance {
      constructor() {
        super()
        fakes.push(this)
      }
    } as unknown as typeof WebAssembly.Instance
    const renderer = new Renderer(MODULE)
    renderer.addFont({ name: 'Inter', data: new Uint8Array([65]) })
    const options = { ...SIZE, css: 'p{}', images: [image('a', 1)] }
    renderer.render(<p />, options)
    fakes[0]!.crash = 'render'
    expect(codeOf(() => renderer.render(<p />, options))).toBe('trap')
    expect([...renderer.render(<p />, options)]).toEqual(PNG)
    expect(fakes.length).toBe(2)
    expect(fakes[1]!.calls).toEqual(['font Inter:65', 'sheet p{}', 'image a:1', 'render 10 5 1 0'])

    // What crashed the instance isn't sent to the next one.
    fakes[1]!.crash = 'font'
    expect(codeOf(() => renderer.addFont({ name: 'Bad', data: new Uint8Array([66]) }))).toBe('trap')
    renderer.render(<p />, SIZE)
    expect(fakes[2]!.calls).toEqual(['font Inter:65', 'sheet p{}', 'render 10 5 1 0'])
  })

  test('a renderer made from an instance stays dead', () => {
    const { fake, renderer } = fakeRenderer()
    fake.crash = 'render'
    expect(codeOf(() => renderer.render(<p />, SIZE))).toBe('trap')
    expect(codeOf(() => renderer.render(<p />, SIZE))).toBe('dead')
  })

  test("a component's own error is not a crash", () => {
    const { renderer } = fakeRenderer()
    const Broken = () => {
      throw new RangeError('mine')
    }
    expect(() => renderer.render(<Broken />, SIZE)).toThrow(RangeError)
    expect([...renderer.render(<p />, SIZE)]).toEqual(PNG)
  })
})

describe('missing characters', () => {
  test('are listed by code point', () => {
    expect(fakeRenderer().renderer.missing(<p>ab語🎧</p>)).toEqual(['語', '🎧'])
  })

  test('fallback fonts are loaded once per character', async () => {
    const { renderer } = fakeRenderer()
    const asked: string[][] = []
    // Has é, and nothing for ü.
    const load = async (characters: string[]) => {
      asked.push(characters)
      return [{ data: new Uint8Array([0xe9]) }]
    }
    expect([...(await renderWithFallback(renderer, <p>aéü</p>, SIZE, load))]).toEqual(PNG)
    await renderWithFallback(renderer, <p>aéü</p>, SIZE, load)
    expect(asked).toEqual([['é', 'ü']])
  })

  test('two renders at once add the font once', async () => {
    const { fake, renderer } = fakeRenderer()
    const load = async () => [{ data: new Uint8Array([0xe9]) }]
    await Promise.all([1, 2].map(() => renderWithFallback(renderer, <p>é</p>, SIZE, load)))
    expect(fake.calls.filter((call) => call.startsWith('font'))).toEqual(['font :233'])
  })

  test('a failed load is tried again', async () => {
    const { renderer } = fakeRenderer()
    const failing = () => Promise.reject(new Error('offline'))
    await expect(renderWithFallback(renderer, <p>é</p>, SIZE, failing)).rejects.toThrow('offline')
    let loaded = 0
    await renderWithFallback(renderer, <p>é</p>, SIZE, async () => (loaded++, []))
    expect(loaded).toBe(1)
  })
})

describe('imageResponse', () => {
  test('is a PNG with the given status and headers', async () => {
    const { fake, renderer } = fakeRenderer()
    const response = imageResponse(renderer, <p />, { ...SIZE, scale: 2, status: 201, headers: { 'Cache-Control': 'max-age=60' } })
    expect(response.status).toBe(201)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toBe('max-age=60')
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(PNG)
    expect(fake.calls).toEqual(['render 20 10 2 0'])
  })
})
