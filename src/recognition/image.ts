/** Minimal RGBA raster (same layout as the browser's ImageData), so recognition runs in tests too. */
export interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray | Uint8Array
}

function px(img: RgbaImage, x: number, y: number, c: number): number {
  const xi = x < 0 ? 0 : x >= img.width ? img.width - 1 : x
  const yi = y < 0 ? 0 : y >= img.height ? img.height - 1 : y
  return img.data[(yi * img.width + xi) * 4 + c]!
}

/** Bilinear sample of one channel at a fractional position; edges are clamped. */
export function sample(img: RgbaImage, x: number, y: number, c: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const top = px(img, x0, y0, c) * (1 - fx) + px(img, x0 + 1, y0, c) * fx
  const bottom = px(img, x0, y0 + 1, c) * (1 - fx) + px(img, x0 + 1, y0 + 1, c) * fx
  return top * (1 - fy) + bottom * fy
}

/** Luminance plane per image, computed once — patch sampling is the hot loop of recognition. */
const planes = new WeakMap<RgbaImage, Float32Array>()

function lumaPlane(img: RgbaImage): Float32Array {
  let p = planes.get(img)
  if (!p) {
    p = new Float32Array(img.width * img.height)
    const d = img.data
    for (let i = 0; i < p.length; i++) p[i] = 0.299 * d[i * 4]! + 0.587 * d[i * 4 + 1]! + 0.114 * d[i * 4 + 2]!
    planes.set(img, p)
  }
  return p
}

export function lum(img: RgbaImage, x: number, y: number): number {
  const p = lumaPlane(img)
  const w = img.width
  const h = img.height
  let x0 = Math.floor(x)
  let y0 = Math.floor(y)
  let fx = x - x0
  let fy = y - y0
  if (x0 < 0) (x0 = 0), (fx = 0)
  else if (x0 >= w - 1) (x0 = w - 1), (fx = 0)
  if (y0 < 0) (y0 = 0), (fy = 0)
  else if (y0 >= h - 1) (y0 = h - 1), (fy = 0)
  const o = y0 * w + x0
  const right = fx > 0 ? 1 : 0
  const down = fy > 0 ? w : 0
  const top = p[o]! * (1 - fx) + p[o + right]! * fx
  const bottom = p[o + down]! * (1 - fx) + p[o + down + right]! * fx
  return top * (1 - fy) + bottom * fy
}

/**
 * Grey conversions. The game greys out inactive rooms with its own formula, so templates are
 * built with both and the better match wins.
 */
export type GreyMode = 'luma' | 'mean' | 'max'

function grey(img: RgbaImage, x: number, y: number, mode: GreyMode): number {
  if (mode === 'luma') return lum(img, x, y)
  const r = sample(img, x, y, 0)
  const g = sample(img, x, y, 1)
  const b = sample(img, x, y, 2)
  return mode === 'mean' ? (r + g + b) / 3 : Math.max(r, g, b)
}

/**
 * k×k grey samples over a window of half-width `half` and half-height `half * aspect`. Each sample
 * averages a 2×2 spread inside its cell, so fine detail does not alias differently at each resolution.
 */
export function lumPatch(img: RgbaImage, cx: number, cy: number, half: number, k: number, aspect = 1, mode: GreyMode = 'luma'): Float32Array {
  const out = new Float32Array(k * k)
  const dx = half / k / 2
  const dy = (half * aspect) / k / 2
  for (let j = 0; j < k; j++) {
    const y = cy + ((2 * j + 1) / k - 1) * half * aspect
    for (let i = 0; i < k; i++) {
      const x = cx + ((2 * i + 1) / k - 1) * half
      out[j * k + i] = (grey(img, x - dx, y - dy, mode) + grey(img, x + dx, y - dy, mode) + grey(img, x - dx, y + dy, mode) + grey(img, x + dx, y + dy, mode)) / 4
    }
  }
  return out
}

/** A room icon prepared for masked normalised cross-correlation. */
export interface IconTemplate {
  id: string
  k: number
  /** Zero-mean, unit-length luminance over the opaque pixels; 0 elsewhere. */
  norm: Float32Array
  mask: Uint8Array
  count: number
  /** Same for the gradient magnitude (edges survive the game's grey-out of inactive rooms). */
  edgeNorm: Float32Array
  edgeMask: Uint8Array
  edgeCount: number
  /**
   * The middle of the icon (radius INNER of the half-size) at full resolution. Reward vaults share
   * one spiked frame and differ only in the symbol inside, which the whole-icon comparison drowns out.
   */
  inner: { norm: Float32Array; mask: Uint8Array; count: number } | null
}

/** Radius of the icon centre compared on its own, as a fraction of the icon's half-size. */
export const INNER = 0.55

/** Gradient magnitude of a k×k patch (central differences; the 1-pixel border is 0). */
export function edges(values: Float32Array, k: number): Float32Array {
  const out = new Float32Array(k * k)
  for (let j = 1; j < k - 1; j++) {
    for (let i = 1; i < k - 1; i++) {
      const gx = values[j * k + i + 1]! - values[j * k + i - 1]!
      const gy = values[(j + 1) * k + i]! - values[(j - 1) * k + i]!
      out[j * k + i] = Math.sqrt(gx * gx + gy * gy)
    }
  }
  return out
}

function normalise(values: Float32Array, mask: Uint8Array): { norm: Float32Array; count: number } | null {
  let count = 0
  let sum = 0
  for (let i = 0; i < values.length; i++) {
    if (!mask[i]) continue
    count++
    sum += values[i]!
  }
  if (count < 8) return null
  const mean = sum / count
  const norm = new Float32Array(values.length)
  let len = 0
  for (let i = 0; i < values.length; i++) {
    if (!mask[i]) continue
    norm[i] = values[i]! - mean
    len += norm[i]! * norm[i]!
  }
  len = Math.sqrt(len)
  if (len < 1e-6) return null
  for (let i = 0; i < values.length; i++) norm[i] = norm[i]! / len
  return { norm, count }
}

export function makeTemplate(id: string, icon: RgbaImage, k: number, mode: GreyMode = 'luma'): IconTemplate | null {
  const half = icon.width / 2
  const values = lumPatch(icon, half, icon.height / 2, half, k, 1, mode)
  const alphaMask = (h: number, within: Uint8Array | null) => {
    const m = new Uint8Array(k * k)
    for (let j = 0; j < k; j++) {
      for (let i = 0; i < k; i++) {
        const a = sample(icon, half + ((2 * i + 1) / k - 1) * h, icon.height / 2 + ((2 * j + 1) / k - 1) * h, 3)
        if (a > 127 && (!within || within[j * k + i])) m[j * k + i] = 1
      }
    }
    return m
  }
  const t = templateFromValues(id, values, k, alphaMask(half, null))
  if (!t) return null
  const innerHalf = half * INNER
  const innerMask = alphaMask(innerHalf, circleMask(k, 1))
  const inner = normalise(lumPatch(icon, half, icon.height / 2, innerHalf, k, 1, mode), innerMask)
  return { ...t, inner: inner ? { norm: inner.norm, mask: innerMask, count: inner.count } : null }
}

/** Template from raw k×k grey values (e.g. a patch cut from a screenshot) and the pixels that count. */
export function templateFromValues(id: string, values: Float32Array, k: number, mask: Uint8Array): IconTemplate | null {
  // Edges are only trusted where the whole 3×3 neighbourhood is inside the mask.
  const edgeMask = new Uint8Array(k * k)
  for (let j = 1; j < k - 1; j++) {
    for (let i = 1; i < k - 1; i++) {
      let all = 1
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) all &= mask[(j + dj) * k + i + di]!
      edgeMask[j * k + i] = all
    }
  }
  const plain = normalise(values, mask)
  const edge = normalise(edges(values, k), edgeMask)
  if (!plain || !edge) return null
  return { id, k, norm: plain.norm, mask, count: plain.count, edgeNorm: edge.norm, edgeMask, edgeCount: edge.count, inner: null }
}

/** Disc of radius `r` (fraction of the half-size) — screenshot patches have no alpha, so the icon is cut out round. */
export function circleMask(k: number, r = 0.85): Uint8Array {
  const mask = new Uint8Array(k * k)
  const c = (k - 1) / 2
  const lim = (r * k) / 2
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) if ((i - c) ** 2 + (j - c) ** 2 <= lim * lim) mask[j * k + i] = 1
  return mask
}

/**
 * Normalised cross-correlation restricted to the template's opaque pixels (−1…1).
 * Luminance only, so greyed-out (inactive) rooms still match their coloured icon.
 */
export function maskedNcc(patch: Float32Array, t: IconTemplate): number {
  return ncc(patch, t.norm, t.mask, t.count)
}

/** Score of the icon centre: `patch` sampled over the window shrunk by INNER. */
export function innerNcc(patch: Float32Array, t: IconTemplate): number | null {
  return t.inner ? ncc(patch, t.inner.norm, t.inner.mask, t.inner.count) : null
}

/** Edge-based score: patch edges (from `edges(patch)`) against the template's edges. */
export function edgeNcc(patchEdges: Float32Array, t: IconTemplate): number {
  return ncc(patchEdges, t.edgeNorm, t.edgeMask, t.edgeCount)
}

function ncc(patch: Float32Array, norm: Float32Array, mask: Uint8Array, count: number): number {
  let sum = 0
  let sum2 = 0
  let dot = 0
  for (let i = 0; i < patch.length; i++) {
    if (!mask[i]) continue
    const p = patch[i]!
    sum += p
    sum2 += p * p
    dot += p * norm[i]!
  }
  const variance = sum2 - (sum * sum) / count
  return variance < 1e-6 ? 0 : dot / Math.sqrt(variance)
}
