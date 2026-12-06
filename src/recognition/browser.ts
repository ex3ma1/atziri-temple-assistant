import { GRID_ROOMS } from '../domain/catalog'
import { type IconTemplate, makeTemplate } from './image'
import { TEMPLATE_K } from './console'

async function decode(src: string): Promise<{ img: HTMLImageElement; data: ImageData }> {
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas is not available')
  ctx.drawImage(img, 0, 0)
  return { img, data: ctx.getImageData(0, 0, canvas.width, canvas.height) }
}

let templates: Promise<IconTemplate[]> | null = null

/** Templates from the shipped in-game room icons (public/rooms), built once per session. */
export function loadTemplates(): Promise<IconTemplate[]> {
  templates ??= Promise.all(
    GRID_ROOMS.map(async (r) => {
      try {
        const { data } = await decode(`${import.meta.env.BASE_URL}rooms/${r.id}.webp`)
        return [makeTemplate(r.id, data, TEMPLATE_K, 'luma'), makeTemplate(r.id, data, TEMPLATE_K, 'mean')]
      } catch {
        return []
      }
    }),
  ).then((list) => list.flat().filter((t): t is IconTemplate => t !== null))
  return templates
}

export interface Screenshot {
  url: string
  data: ImageData
}

export async function screenshotFromBlob(blob: Blob): Promise<Screenshot> {
  const url = URL.createObjectURL(blob)
  try {
    const { data } = await decode(url)
    return { url, data }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

/** First image in a paste / drop payload, if any. */
export function imageFromTransfer(dt: DataTransfer | null): File | null {
  if (!dt) return null
  for (const item of Array.from(dt.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile()
      if (f) return f
    }
  }
  return Array.from(dt.files ?? []).find((f) => f.type.startsWith('image/')) ?? null
}
