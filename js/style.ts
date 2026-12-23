/** Properties whose numbers have no unit: React's list, so a style means the same in both. */
const UNITLESS = new Set(
  (
    'animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup ' +
    'boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow ' +
    'gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp ' +
    'lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity ' +
    'strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex ' +
    'MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder ' +
    'msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount ' +
    'WebkitBoxFlex WebkitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow ' +
    'WebkitFlexPositive WebkitFlexShrink WebkitLineClamp'
  ).split(' '),
)

const prefixes = new Map<string, string>()

/** `fontSize` to `font-size:`, `WebkitLineClamp` to `-webkit-line-clamp:`, `--x` to `--x:`. */
export function declarationPrefix(property: string): string {
  if (property.startsWith('--')) return `${property}:`
  let prefix = prefixes.get(property)
  if (prefix === undefined) {
    prefix = `${property.replace(/[A-Z]/g, '-$&').toLowerCase().replace(/^ms-/, '-ms-')}:`
    prefixes.set(property, prefix)
  }
  return prefix
}

/** A declaration's value as CSS, or `''` when React would leave the declaration out. */
export function declarationValue(property: string, value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (value === null || value === undefined || typeof value === 'boolean') return ''
  if (typeof value === 'number' && value !== 0 && !UNITLESS.has(property) && !property.startsWith('--')) return `${value}px`
  return String(value).trim()
}

/** An `<img>` `width` or `height` attribute as a CSS length, or `''` when HTML would ignore it. */
export function dimension(value: unknown): string {
  if (typeof value === 'number') return value >= 0 && value < Infinity ? `${value}px` : ''
  if (typeof value !== 'string') return ''
  const match = /^\s*(\d+(?:\.\d+)?)\.?(%?)/.exec(value)
  return match ? `${match[1]}${match[2] || 'px'}` : ''
}
