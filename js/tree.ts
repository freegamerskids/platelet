import { PlateletError } from './errors.js'
import { declarationPrefix, declarationValue, dimension } from './style.js'

/** A React element, or a plain object of the same shape. */
export interface JsxElement {
  type: unknown
  props?: unknown
}

/** What can be rendered. Promises are here because `ReactNode` has them; rendering one is an error. */
export type JsxNode = string | number | bigint | boolean | null | undefined | JsxElement | Iterable<JsxNode> | PromiseLike<unknown>

type Props = Record<string, unknown>

const ELEMENT = Symbol.for('react.transitional.element')
const LEGACY_ELEMENT = Symbol.for('react.element')
const MEMO = Symbol.for('react.memo')
const FORWARD_REF = Symbol.for('react.forward_ref')
/** Types that only group their children. */
const GROUPS = new Set<unknown>(['react.fragment', 'react.strict_mode', 'react.profiler', 'react.suspense'].map((name) => Symbol.for(name)))
/** Elements that can't have children. */
const VOID = new Set(['img', 'br', 'hr', 'wbr'])

const NO_PROPS: Props = {}
const NO_PARENT = 0xffffffff
const MAGIC = 0x31544c50 // "PLT1"
const HEADER_BYTES = 12

// A node's u32s: kind, parent, then the start and length of each string.
const NODE_WORDS = 12
const TAG = 2
const ID = 4
const CLASS = 6
const STYLE = 8
/** `src` of an element, characters of a text node. */
const CONTENT = 10

/** Longer strings rarely repeat, so they aren't worth hashing. Also keeps their UTF-8 length below `PACK`. */
const MAX_SHARED = 128
const PACK = 512
/** Up to this length a loop beats the call into `TextEncoder`. */
const MAX_LOOPED = 48

const utf8 = new TextEncoder()

/**
 * Turns JSX into the renderer's wire format (`Tree.read` in pkg/css/tree.blood), calling components
 * on the way. Reuses its buffers: `encode`, then `copyTo` before the next `encode`.
 */
export class TreeEncoder {
  #nodes = new Uint32Array(128 * NODE_WORDS)
  #count = 0
  #bytes = new Uint8Array(16384)
  #length = 0
  /** Strings of this tree already in `#bytes`: start * PACK + length. */
  #shared = new Map<string, number>()
  /** The text node that a following text sibling continues, or -1. */
  #openText = -1

  #sources?: ReadonlyMap<string, Uint8Array>

  /** When rendering, only reference images supplied for this request, not others in the cache. */
  encode(node: unknown, sources?: ReadonlyMap<string, Uint8Array>): number {
    this.#sources = sources
    this.#count = 0
    this.#length = 0
    this.#shared.clear()
    this.#openText = -1
    try {
      this.#child(node, NO_PARENT)
    } finally {
      this.#sources = undefined
    }
    if (!this.#hasOneRoot()) this.#wrapRoots()
    return HEADER_BYTES + this.#count * NODE_WORDS * 4 + this.#length
  }

  /** Writes the encoded tree to the start of `out`. */
  copyTo(out: Uint8Array): void {
    const nodeBytes = this.#count * NODE_WORDS * 4
    out.set(new Uint8Array(new Uint32Array([MAGIC, this.#count, this.#length]).buffer), 0)
    out.set(new Uint8Array(this.#nodes.buffer, 0, nodeBytes), HEADER_BYTES)
    out.set(this.#bytes.subarray(0, this.#length), HEADER_BYTES + nodeBytes)
  }

  #child(node: unknown, parent: number): void {
    switch (typeof node) {
      case 'string':
        if (node !== '') this.#text(node, parent)
        return
      case 'number':
      case 'bigint':
        this.#text(String(node), parent)
        return
      case 'boolean':
      case 'undefined':
        return
      case 'object':
        break
      default:
        throw invalid(`a ${typeof node} can't be rendered`)
    }
    if (node === null) return
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) this.#child(node[i], parent)
      return
    }
    const object = node as Partial<JsxElement> & { $$typeof?: unknown; then?: unknown; [Symbol.iterator]?: unknown }
    const kind = object.$$typeof
    if (kind === ELEMENT || kind === LEGACY_ELEMENT) {
      this.#element(object.type, object.props as Props, parent)
    } else if (kind !== undefined) {
      throw invalid(`${String(kind)} can't be rendered`)
    } else if (typeof object[Symbol.iterator] === 'function') {
      for (const item of node as Iterable<unknown>) this.#child(item, parent)
    } else if (typeof object.then === 'function') {
      throw invalid("a promise can't be rendered: await it before rendering")
    } else if (object.type !== undefined) {
      this.#element(object.type, (object.props as Props | null | undefined) ?? NO_PROPS, parent)
    } else {
      throw invalid(`an object with keys {${Object.keys(node).join(', ')}} can't be rendered`)
    }
  }

  #element(type: unknown, props: Props, parent: number): void {
    let inner = type
    while (isObject(inner) && inner.$$typeof === MEMO) inner = inner.type
    if (typeof inner === 'string') {
      this.#host(inner, props, parent)
    } else if (typeof inner === 'function') {
      if (inner.prototype?.isReactComponent) throw invalid(`<${nameOf(inner)}> is a class component: only function components are supported`)
      this.#result(inner(props), inner, parent)
    } else if (GROUPS.has(inner)) {
      this.#child(props.children, parent)
    } else if (isObject(inner) && inner.$$typeof === FORWARD_REF) {
      const render = inner.render as (props: Props, ref: unknown) => unknown
      this.#result(render(props, props.ref ?? null), render, parent)
    } else {
      const what = isObject(inner) && inner.$$typeof ? inner.$$typeof : inner
      throw invalid(`an element of type ${String(what)} isn't supported`)
    }
  }

  /** Renders what `component` returned. */
  #result(node: unknown, component: Function, parent: number): void {
    if (isObject(node) && typeof node.then === 'function') {
      // The error below is the one to report, not a rejection nobody handles.
      Promise.resolve(node).catch(() => {})
      throw invalid(`<${nameOf(component)}> is async: load its data before rendering and pass it as props`)
    }
    this.#child(node, parent)
  }

  #host(tag: string, props: Props, parent: number): void {
    if (tag === 'svg') throw invalid("<svg> isn't supported: pass it as an image and use <img>")
    if (props.dangerouslySetInnerHTML != null) throw invalid(`dangerouslySetInnerHTML on <${tag}> isn't supported: use elements`)

    const index = this.#node(0, parent)
    const at = index * NODE_WORDS
    this.#string(at + TAG, tag)
    this.#string(at + ID, attribute(props.id))
    this.#string(at + CLASS, attribute(props.className ?? props.class))
    this.#style(at + STYLE, tag, props)
    if (tag === 'img') {
      const src = source(props.src)
      if (!this.#sources || this.#sources.has(src)) this.#string(at + CONTENT, src)
    }

    if (VOID.has(tag)) return
    this.#child(props.children, index)
    this.#openText = -1
  }

  #style(slot: number, tag: string, props: Props): void {
    const start = this.#length
    if (tag === 'img') {
      this.#declaration('width:', dimension(props.width))
      this.#declaration('height:', dimension(props.height))
    }
    const style = props.style
    if (typeof style === 'string') {
      if (this.#length === start) {
        this.#string(slot, style)
        return
      }
      this.#append(style)
    } else if (isObject(style)) {
      for (const property in style) this.#declaration(declarationPrefix(property), declarationValue(property, style[property]))
    }
    if (this.#length === start) return
    this.#nodes[slot] = start
    this.#nodes[slot + 1] = this.#length - start
  }

  #declaration(prefix: string, value: string): void {
    if (value === '') return
    this.#append(prefix)
    this.#append(value)
    this.#append(';')
  }

  /** Adjacent texts are one text in the browser, so they become one node and shape and wrap together. */
  #text(text: string, parent: number): void {
    if (this.#openText < 0) {
      const index = this.#node(1, parent)
      this.#nodes[index * NODE_WORDS + CONTENT] = this.#length
      this.#openText = index
    }
    const start = this.#length
    this.#append(text)
    this.#nodes[this.#openText * NODE_WORDS + CONTENT + 1]! += this.#length - start
  }

  /** Adds a node with empty strings and returns its index. */
  #node(kind: 0 | 1, parent: number): number {
    const at = this.#count * NODE_WORDS
    if (at + NODE_WORDS > this.#nodes.length) this.#growNodes()
    this.#nodes.fill(0, at, at + NODE_WORDS)
    this.#nodes[at] = kind
    this.#nodes[at + 1] = parent
    this.#openText = -1
    return this.#count++
  }

  #string(slot: number, text: string): void {
    if (text === '') return
    const shareable = text.length <= MAX_SHARED
    if (shareable) {
      const known = this.#shared.get(text)
      if (known !== undefined) {
        this.#nodes[slot] = Math.floor(known / PACK)
        this.#nodes[slot + 1] = known % PACK
        return
      }
    }
    const start = this.#length
    this.#append(text)
    const length = this.#length - start
    this.#nodes[slot] = start
    this.#nodes[slot + 1] = length
    if (shareable) this.#shared.set(text, start * PACK + length)
  }

  #append(text: string): void {
    // A UTF-16 unit takes at most three bytes.
    const room = this.#length + text.length * 3
    if (room > this.#bytes.length) this.#growBytes(room)
    let rest = text
    if (text.length <= MAX_LOOPED) {
      const bytes = this.#bytes
      const start = this.#length
      let i = 0
      for (; i < text.length; i++) {
        const unit = text.charCodeAt(i)
        if (unit > 0x7f) break
        bytes[start + i] = unit
      }
      this.#length = start + i
      if (i === text.length) return
      rest = text.slice(i)
    }
    this.#length += utf8.encodeInto(rest, this.#bytes.subarray(this.#length)).written
  }

  #growNodes(): void {
    const grown = new Uint32Array(this.#nodes.length * 2)
    grown.set(this.#nodes)
    this.#nodes = grown
  }

  #growBytes(room: number): void {
    const grown = new Uint8Array(Math.max(room, this.#bytes.length * 2))
    grown.set(this.#bytes.subarray(0, this.#length))
    this.#bytes = grown
  }

  #hasOneRoot(): boolean {
    if (this.#count === 0 || this.#nodes[0] !== 0) return false
    for (let i = 1; i < this.#count; i++) if (this.#nodes[i * NODE_WORDS + 1] === NO_PARENT) return false
    return true
  }

  /** The wire format has one root element: puts a `<div>` around a fragment, a lone text or nothing. */
  #wrapRoots(): void {
    if ((this.#count + 1) * NODE_WORDS > this.#nodes.length) this.#growNodes()
    const nodes = this.#nodes
    nodes.copyWithin(NODE_WORDS, 0, this.#count * NODE_WORDS)
    this.#count++
    for (let i = 1; i < this.#count; i++) {
      const parent = nodes[i * NODE_WORDS + 1]!
      nodes[i * NODE_WORDS + 1] = parent === NO_PARENT ? 0 : parent + 1
    }
    nodes.fill(0, 0, NODE_WORDS)
    nodes[1] = NO_PARENT
    this.#string(TAG, 'div')
  }
}

const invalid = (message: string) => new PlateletError('invalid_node', message)

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const nameOf = (component: Function & { displayName?: string }) => component.displayName || component.name || 'Component'

/** An attribute's text; like React, nothing for a boolean, function or symbol. */
function attribute(value: unknown): string {
  if (typeof value === 'string') return value
  return value == null || typeof value === 'boolean' || typeof value === 'function' || typeof value === 'symbol' ? '' : String(value)
}

function source(src: unknown): string {
  if (typeof src === 'string') return src
  if (src == null || typeof src === 'boolean') return ''
  if (src instanceof URL) return src.href
  throw invalid('<img> src must be a string: pass the bytes in the `images` option')
}
