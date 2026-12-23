import { describe, expect, test } from 'bun:test'
import { forwardRef, lazy, memo, StrictMode, Suspense, Component, createContext, type ReactNode } from 'react'
import { PlateletError } from '../errors.ts'
import { TreeEncoder } from '../tree.ts'
import { encode, readWire, tree } from './wire.ts'

function failure(node: unknown): PlateletError {
  try {
    encode(node)
  } catch (error) {
    if (error instanceof PlateletError) return error
    throw error
  }
  throw new Error('encoded without an error')
}

describe('elements', () => {
  test('keep their attributes and nesting', () => {
    expect(
      tree(
        <main id="a" className="x y">
          <p className="x y">Hi</p>
          <br />
          <b>there</b>
        </main>,
      ),
    ).toEqual({
      tag: 'main',
      id: 'a',
      class: 'x y',
      children: [{ tag: 'p', class: 'x y', children: [{ text: 'Hi' }] }, { tag: 'br' }, { tag: 'b', children: [{ text: 'there' }] }],
    })
  })

  test('exact bytes of a small tree', () => {
    const wire = encode(<b className="b">é</b>)
    const words = new Uint32Array(wire.slice(0, 12 + 96).buffer)
    expect([...words.subarray(1)]).toEqual([2, 3, ...[0, 0xffffffff, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0], ...[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2]])
    expect([...wire.subarray(0, 4)]).toEqual([0x50, 0x4c, 0x54, 0x31])
    expect([...wire.subarray(108)]).toEqual([0x62, 0xc3, 0xa9])
  })

  test('plain objects and elements of older React', () => {
    const plain = { type: 'div', props: { class: 'c', children: [{ type: 'i' }, 'x'] } }
    const expected = { tag: 'div', class: 'c', children: [{ tag: 'i' }, { text: 'x' }] }
    expect(tree(plain)).toEqual(expected)
    expect(tree({ $$typeof: Symbol.for('react.element'), ...plain })).toEqual(expected)
  })

  test('repeated strings are stored once', () => {
    const rows = (n: number) => encode(<ul>{Array.from({ length: n }, (_, i) => <li key={i} className="some-long-row-class" />)}</ul>).length - n * 48
    expect(rows(50)).toBe(rows(1))
  })

  test('strings of every length and script survive buffer growth', () => {
    const texts = ['a'.repeat(47) + 'é', 'x'.repeat(49), '日本語 🎧 Älva', '🎧'.repeat(20000), 'q'.repeat(100000)]
    const node = <div>{Array.from({ length: 300 }, (_, i) => <p key={i} title="" className={texts[i % texts.length]!.slice(0, 200)}>{texts[i % texts.length]}</p>)}</div>
    const read = tree(node)
    expect(read.children!.length).toBe(300)
    read.children!.forEach((child, i) => expect(child.children![0]!.text === texts[i % texts.length]).toBe(true))
  })

  test('a lone surrogate becomes the replacement character', () => {
    expect(tree(<p>{'a\ud800b'}</p>).children).toEqual([{ text: 'a\ufffdb' }])
  })

  test('an encoder can be used again, also after an error', () => {
    const encoder = new TreeEncoder()
    encode(<div id="first">one two three</div>, encoder)
    expect(() => encode(<div>text<svg /></div>, encoder)).toThrow(PlateletError)
    expect(readWire(encode(<p>x</p>, encoder))).toEqual({ tag: 'p', children: [{ text: 'x' }] })
  })
})

describe('children', () => {
  test('null, booleans and empty strings render nothing, zero renders', () => {
    expect(tree(<p>{null}{undefined}{true}{false}{''}{0}</p>).children).toEqual([{ text: '0' }])
  })

  test('adjacent texts merge, also across fragments and components', () => {
    const Name = () => <>Mira</>
    expect(tree(<p>@<Name /> · {12}{null}<>{' pl'}{['a', 'ys']}</></p>).children).toEqual([{ text: '@Mira · 12 plays' }])
  })

  test('an element between texts separates them', () => {
    expect(tree(<p>a<b>b</b>c<br />d</p>).children).toEqual([
      { text: 'a' },
      { tag: 'b', children: [{ text: 'b' }] },
      { text: 'c' },
      { tag: 'br' },
      { text: 'd' },
    ])
    expect(tree(<p><b>a</b>b</p>).children).toEqual([{ tag: 'b', children: [{ text: 'a' }] }, { text: 'b' }])
  })

  test('iterables', () => {
    function* items() {
      yield <i key="1" />
      yield 'x'
    }
    expect(tree(<p>{items()}{new Set(['y', 'z'])}</p>).children).toEqual([{ tag: 'i' }, { text: 'xyz' }])
  })
})

describe('components', () => {
  test('functions, memo, forwardRef and grouping types', () => {
    const Label = ({ text, children }: { text: string; children?: ReactNode }) => <b>{text}{children}</b>
    const Memo = memo(memo(Label))
    const Ref = forwardRef<HTMLElement, { text: string }>(({ text }, ref) => <i>{text}{ref === null ? '' : '!'}</i>)
    const MemoRef = memo(Ref)
    expect(tree(<StrictMode><Suspense><p><Label text="a">b</Label><Memo text="c" /><Ref text="d" /><MemoRef text="e" /></p></Suspense></StrictMode>)).toEqual({
      tag: 'p',
      children: [
        { tag: 'b', children: [{ text: 'ab' }] },
        { tag: 'b', children: [{ text: 'c' }] },
        { tag: 'i', children: [{ text: 'd' }] },
        { tag: 'i', children: [{ text: 'e' }] },
      ],
    })
  })

  test('errors thrown by a component are passed on', () => {
    const Broken = () => {
      throw new RangeError('mine')
    }
    expect(() => encode(<Broken />)).toThrow(RangeError)
  })
})

describe('root', () => {
  test('several roots, a lone text and nothing get a div', () => {
    expect(tree(<><i><b>1</b></i>two</>)).toEqual({ tag: 'div', children: [{ tag: 'i', children: [{ tag: 'b', children: [{ text: '1' }] }] }, { text: 'two' }] })
    expect(tree('hi')).toEqual({ tag: 'div', children: [{ text: 'hi' }] })
    expect(tree(null)).toEqual({ tag: 'div' })
  })

  test('the div fits when the nodes fill the buffer', () => {
    for (const count of [127, 128, 129]) expect(tree(Array.from({ length: count }, (_, i) => <i key={i} />)).children!.length).toBe(count)
  })
})

describe('style', () => {
  const style = (value: unknown) => tree({ type: 'p', props: { style: value } }).style

  test('numbers get px, except zero and unitless properties', () => {
    expect(style({ fontSize: 14, marginTop: 0, top: -1.5, lineHeight: 1.2, flexGrow: 1, opacity: 0.5, zIndex: 3 })).toBe(
      'font-size:14px;margin-top:0;top:-1.5px;line-height:1.2;flex-grow:1;opacity:0.5;z-index:3;',
    )
  })

  test('vendor prefixes and custom properties', () => {
    expect(style({ WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', msFlex: 1, '--pf-Accent': '#fff', '--n': 4 })).toBe(
      '-webkit-line-clamp:2;-webkit-box-orient:vertical;-ms-flex:1;--pf-Accent:#fff;--n:4;',
    )
  })

  test('empty values are left out and others trimmed', () => {
    expect(style({ color: null, margin: undefined, padding: '', top: false, width: ' 50% ' })).toBe('width:50%;')
    expect(style({ color: null })).toBeUndefined()
  })

  test('strings stay as they are', () => {
    expect(style('color: red')).toBe('color: red')
  })
})

describe('img', () => {
  test('attributes come before the style, so the style wins', () => {
    expect(tree(<img src="https://x/a.png" alt="A" width={40} height="50%" style={{ width: 20 }} />)).toEqual({
      tag: 'img',
      src: 'https://x/a.png',
      style: 'width:40px;height:50%;width:20px;',
    })
    expect(tree({ type: 'img', props: { width: '12.5px', style: 'color:red' } }).style).toBe('width:12.5px;color:red')
  })

  test('sizes HTML would ignore are left out', () => {
    expect(tree(<img width="auto" height={-1} />)).toEqual({ tag: 'img' })
    expect(tree(<img width={NaN} height="" />)).toEqual({ tag: 'img' })
  })

  test('only an img has a src and sizes', () => {
    expect(tree({ type: 'div', props: { src: 'x', width: 4 } })).toEqual({ tag: 'div' })
  })
})

describe('what is not supported', () => {
  class Old extends Component {
    override render() {
      return null
    }
  }
  const Context = createContext(0)
  const Lazy = lazy(async () => ({ default: () => null }))
  async function Loader() {
    throw new Error('nobody handles this')
  }
  const cases: [string, unknown, RegExp][] = [
    ['async component', { type: Loader }, /<Loader> is async/],
    ['promise', <p>{Promise.resolve('x')}</p>, /promise/],
    ['class component', <Old />, /<Old> is a class component/],
    ['context provider', <Context value={1}>x</Context>, /react\.context/],
    ['lazy component', <Lazy />, /react\.lazy/],
    ['svg', <p><svg><path d="M0 0" /></svg></p>, /<svg>/],
    ['raw HTML', <p dangerouslySetInnerHTML={{ __html: 'x' }} />, /dangerouslySetInnerHTML on <p>/],
    ['object', <p>{{ a: 1, b: 2 } as never}</p>, /\{a, b\}/],
    ['function child', <p>{(() => 'x') as never}</p>, /function/],
    ['symbol child', <p>{Symbol('s') as never}</p>, /symbol/],
    ['undefined component', { $$typeof: Symbol.for('react.element'), type: undefined, props: {} }, /type undefined/],
    ['bytes as src', { type: 'img', props: { src: new Uint8Array(1) } }, /src must be a string/],
  ]
  test.each(cases)('%s', (_, node, message) => {
    const error = failure(node)
    expect(error.code).toBe('invalid_node')
    expect(error.message).toMatch(message)
  })
})
