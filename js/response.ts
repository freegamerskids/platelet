import type { Renderer, RenderOptions } from './index.js'
import type { JsxNode } from './tree.js'

export type ImageResponseOptions = Omit<RenderOptions, 'format'> & ResponseInit

/** A response with the PNG of `node`. A `Content-Type` in `headers` wins over `image/png`. */
export function imageResponse(renderer: Renderer, node: JsxNode, options: ImageResponseOptions): Response {
  const { width, height, scale, css, images, headers: given, ...init } = options
  const png = renderer.render(node, { width, height, scale, css, images })
  const headers = new Headers(given)
  if (!headers.has('content-type')) headers.set('content-type', 'image/png')
  return new Response(png, { ...init, headers })
}
