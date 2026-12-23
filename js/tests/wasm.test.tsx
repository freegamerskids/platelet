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

test('supported RTL renders, while explicit controls and unsupported scripts fail without breaking later renders', () => {
  const renderer = new Renderer(wasm)
  renderer.addFont({ name: 'Noto Sans Hebrew', data: file('fonts/noto-sans-hebrew-regular.ttf') })
  renderer.addFont({ name: 'Noto Naskh Arabic', data: file('fonts/noto-naskh-arabic-regular.ttf') })
  const draw = (label: string, direction?: 'ltr' | 'rtl') => renderer.render(
    <div style={{ fontFamily: 'Noto Sans Hebrew, Noto Naskh Arabic', direction, width: 120, height: 40 }}>{label}</div>,
    { width: 120, height: 40, format: 'raw' },
  )
  for (const label of ['שלום', 'مرحبا']) {
    expect(draw(label).some((byte, i) => i % 4 === 3 && byte !== 0)).toBe(true)
    expect(draw(label, 'rtl')).not.toEqual(draw(label, 'ltr'))
  }
  for (const label of ['a\u202Eb', '\u0710']) {
    expect(() => draw(label)).toThrow(PlateletError)
    try {
      draw(label)
    } catch (error) {
      expect((error as PlateletError).code).toBe('right_to_left')
    }
  }
  expect(draw('Hello').some((byte, i) => i % 4 === 3 && byte !== 0)).toBe(true)
})
