/** Just enough PNG to compare renders: 8 bits per channel, not interlaced. */
import { crc32, deflateSync, inflateSync } from 'node:zlib'

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
/** Samples per pixel by color type. */
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

/** Decodes to RGBA with straight alpha. */
export function decodePng(bytes) {
  const png = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG')
  let width = 0
  let height = 0
  let type = 0
  let palette = null
  let transparency = null
  const data = []
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at)
    const name = png.toString('latin1', at + 4, at + 8)
    const body = png.subarray(at + 8, at + 8 + length)
    if (crc32(png.subarray(at + 4, at + 8 + length)) !== png.readUInt32BE(at + 8 + length)) throw new Error(`PNG: bad checksum in ${name}`)
    if (name === 'IHDR') {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      type = body[9]
      if (body[8] !== 8 || !(type in CHANNELS) || body[12] !== 0) throw new Error(`PNG: depth ${body[8]}, color type ${type}, interlace ${body[12]} isn't supported`)
    } else if (name === 'PLTE') palette = body
    else if (name === 'tRNS') transparency = body
    else if (name === 'IDAT') data.push(body)
    at += 12 + length
  }

  const channels = CHANNELS[type]
  const stride = width * channels
  const raw = inflateSync(Buffer.concat(data))
  if (raw.length !== (stride + 1) * height) throw new Error('PNG: wrong amount of pixel data')
  const samples = unfilter(raw, stride, height, channels)

  const rgba = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const s = i * channels
    const v = samples[s]
    let pixel
    if (type === 0) pixel = [v, v, v, transparency && transparency.readUInt16BE(0) === v ? 0 : 255]
    else if (type === 2) {
      const [r, g, b] = [v, samples[s + 1], samples[s + 2]]
      const clear = transparency && transparency.readUInt16BE(0) === r && transparency.readUInt16BE(2) === g && transparency.readUInt16BE(4) === b
      pixel = [r, g, b, clear ? 0 : 255]
    } else if (type === 3) pixel = [palette[v * 3], palette[v * 3 + 1], palette[v * 3 + 2], transparency?.[v] ?? 255]
    else if (type === 4) pixel = [v, v, v, samples[s + 1]]
    else pixel = [v, samples[s + 1], samples[s + 2], samples[s + 3]]
    rgba.set(pixel, i * 4)
  }
  return { width, height, rgba }
}

function unfilter(raw, stride, height, step) {
  const out = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const from = y * (stride + 1) + 1
    const to = y * stride
    for (let x = 0; x < stride; x++) {
      const left = x >= step ? out[to + x - step] : 0
      const up = y > 0 ? out[to + x - stride] : 0
      const corner = x >= step && y > 0 ? out[to + x - stride - step] : 0
      let predicted = 0
      if (filter === 1) predicted = left
      else if (filter === 2) predicted = up
      else if (filter === 3) predicted = (left + up) >> 1
      else if (filter === 4) predicted = paeth(left, up, corner)
      else if (filter !== 0) throw new Error(`PNG: filter ${filter}`)
      out[to + x] = raw[from + x] + predicted
    }
  }
  return out
}

function paeth(left, up, corner) {
  const p = left + up - corner
  const a = Math.abs(p - left)
  const b = Math.abs(p - up)
  const c = Math.abs(p - corner)
  return a <= b && a <= c ? left : b <= c ? up : corner
}

function chunk(name, body) {
  const out = Buffer.alloc(12 + body.length)
  out.writeUInt32BE(body.length, 0)
  out.write(name, 4, 'latin1')
  out.set(body, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length)
  return out
}

/** Encodes opaque RGB. */
export function encodePng(width, height, rgb) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1)
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
