import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { PlateletError, Renderer } from '../index.ts'

const wasm = new WebAssembly.Module(new Uint8Array(readFileSync(new URL('../platelet.wasm', import.meta.url))))
const file = (name: string) => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)))

test('a reused renderer never shows a previous request’s image when its bytes are missing or replaced', () => {
  const renderer = new Renderer(wasm)
  const card = <div style={{ width: 64, height: 64, background: '#123456' }}><img width={64} height={64} src="avatar" /></div>
  const draw = (...images: Uint8Array[]) => renderer.render(card, {
    width: 64, height: 64, format: 'raw', images: images.map(data => ({ src: 'avatar', data })),
  })
  const a = file('images/cover0.jpg')
  const b = file('images/cover1.jpg')
  const empty = draw()
  expect([...empty.slice(0, 4)]).toEqual([18, 52, 86, 255])
  const first = draw(a)
  expect(first).not.toEqual(empty)
  expect(draw()).toEqual(empty)
  expect(draw(b, a)).toEqual(first)
  const second = draw(b)
  expect(second).not.toEqual(first)
  expect(second).not.toEqual(empty)
  expect(draw(new Uint8Array([0]))).toEqual(empty)
  expect(draw(a)).toEqual(first)
})

test('a tree over the node limit is not reported as having full font coverage', () => {
  const renderer = new Renderer(wasm)
  expect(() => renderer.missing(<div>{Array(100_000).fill(<br />)}</div>)).toThrow(/rejected the tree/)
  expect(renderer.missing(<div />)).toEqual([])
})

test('a right-to-left request fails explicitly without breaking later text rendering', () => {
  const renderer = new Renderer(wasm)
  renderer.addFont({ name: 'Inter', data: file('fonts/inter-latin-wght-normal.woff2') })
  const draw = (label: string) => renderer.render(<div style={{ fontFamily: 'Inter' }}>{label}</div>, { width: 120, height: 40, format: 'raw' })
  try {
    draw('مرحبا')
    throw Error('right-to-left text was silently accepted')
  } catch (error) {
    expect(error).toBeInstanceOf(PlateletError)
    expect((error as PlateletError).code).toBe('right_to_left')
  }
  expect(draw('Hello').some((byte, i) => i % 4 === 3 && byte !== 0)).toBe(true)
})
