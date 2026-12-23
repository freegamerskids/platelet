import { TreeEncoder } from '../tree.ts'

export interface WireNode {
  text?: string
  tag?: string
  id?: string
  class?: string
  style?: string
  src?: string
  children?: WireNode[]
}

/** Reads the wire format as `Tree.read` in pkg/css/tree.blood documents it. Empty strings are left out. */
export function readWire(wire: Uint8Array): WireNode {
  const view = new DataView(wire.buffer, wire.byteOffset, wire.byteLength)
  if (new TextDecoder().decode(wire.subarray(0, 4)) !== 'PLT1') throw new Error('bad magic')
  const count = view.getUint32(4, true)
  const length = view.getUint32(8, true)
  const bytes = wire.subarray(12 + count * 48)
  if (bytes.length !== length) throw new Error(`${bytes.length} bytes of strings, header says ${length}`)
  const nodes: WireNode[] = []
  for (let i = 0; i < count; i++) {
    const word = (n: number) => view.getUint32(12 + i * 48 + n * 4, true)
    const string = (n: number) => {
      if (word(n) + word(n + 1) > length) throw new Error(`node ${i} points outside the strings`)
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(word(n), word(n) + word(n + 1)))
    }
    const isText = word(0) === 1
    const node: WireNode = isText ? { text: string(10) } : { tag: string(2) }
    if (!isText) {
      for (const [name, at] of [['id', 4], ['class', 6], ['style', 8], ['src', 10]] as const) if (word(at + 1) > 0) node[name] = string(at)
    }
    const parent = word(1)
    if (i === 0) {
      if (parent !== 0xffffffff) throw new Error('the first node is not the root')
    } else {
      if (parent >= i) throw new Error(`node ${i} comes before its parent ${parent}`)
      ;(nodes[parent]!.children ??= []).push(node)
    }
    nodes.push(node)
  }
  return nodes[0]!
}

export function encode(node: unknown, encoder = new TreeEncoder()): Uint8Array {
  const wire = new Uint8Array(encoder.encode(node))
  encoder.copyTo(wire)
  return wire
}

export const tree = (node: unknown) => readWire(encode(node))
