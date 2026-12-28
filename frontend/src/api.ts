export const API_URL = 'http://127.0.0.1:8000'

export type Photo = {
  id: number
  image_url: string
  thumbnail_url: string
}

type ImagePage = {
  total: number
  offset: number
  has_more: boolean
  results: Photo[]
}

export async function getImages(offset: number, signal: AbortSignal): Promise<ImagePage> {
  const response = await fetch(`${API_URL}/images?offset=${offset}&limit=24`, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  const page: ImagePage = await response.json()
  if (page.offset !== offset || !Number.isInteger(page.total) || page.total < 0 ||
      typeof page.has_more !== 'boolean' || !Array.isArray(page.results) ||
      (page.has_more && !page.results.length) ||
      page.results.some(photo => !Number.isInteger(photo.id) ||
        typeof photo.thumbnail_url !== 'string' || typeof photo.image_url !== 'string')) {
    throw new Error('Invalid image page')
  }
  return page
}

export type Health = {
  status: 'ok'
  model: string
  device: string
  total_images: number
}

export async function getHealth(signal: AbortSignal): Promise<Health> {
  const response = await fetch(`${API_URL}/health`, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  const data = await response.json()
  if (data.status !== 'ok' || typeof data.model !== 'string' ||
      typeof data.device !== 'string' || !Number.isInteger(data.total_images)) {
    throw new Error('Invalid health response')
  }
  return data
}
