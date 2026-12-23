/**
 * - `invalid_node`: something in the tree can't be rendered (async or class component, `<svg>`, raw HTML, too many nodes, …)
 * - `invalid_size`: width, height or scale isn't a positive number
 * - `too_large`: the image has more pixels than the renderer allows
 * - `right_to_left`: the text uses explicit bidi controls or an RTL script outside the supported Hebrew and Arabic repertoire
 * - `malformed_font`, `unsupported_font`: `addFont` couldn't use the file
 * - `trap`: the WebAssembly module crashed; the renderer starts a new instance on its next use
 * - `dead`: it crashed before, and was made from an instance, so there is no module to restart from
 * - `internal`: the module returned something this version doesn't know
 */
export type PlateletErrorCode =
  | 'invalid_node'
  | 'invalid_size'
  | 'too_large'
  | 'right_to_left'
  | 'malformed_font'
  | 'unsupported_font'
  | 'trap'
  | 'dead'
  | 'internal'

export class PlateletError extends Error {
  override readonly name = 'PlateletError'
  readonly code: PlateletErrorCode

  constructor(code: PlateletErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.code = code
  }
}
