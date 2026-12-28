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

export type SearchQuery = {
  positive: number[]
  negative: number[]
  text: string
  negativeText: string
  references: Photo[]
  imageWeight: number
}

const PAGE_SIZE = 24

// Cache only validated pages for the local, static image index. No image bytes
// or failed requests are kept. The serialized request includes every ranking input.
const recentPages = new Map<string, { page: ImagePage; expires: number }>()
const CACHE_LIMIT = 12
const CACHE_MS = 30_000

export class QueryTooLongError extends Error {}

export async function getImages(offset: number, signal: AbortSignal, query?: SearchQuery): Promise<ImagePage> {
  const body = query && JSON.stringify({
    text: query.text,
    negative_text: query.negativeText,
    positive_ids: query.positive,
    negative_ids: query.negative,
    reference_ids: query.references.map(photo => photo.id),
    image_weight: query.text && query.references.length ? query.imageWeight : undefined,
    offset, limit: PAGE_SIZE,
  })
  const cached = body && recentPages.get(body)
  if (cached && cached.expires > Date.now()) return cached.page
  const response = body
    ? await fetch(`${API_URL}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal,
      })
    : await fetch(`${API_URL}/images?offset=${offset}&limit=${PAGE_SIZE}`, { signal })
  if (query && response.status === 422) {
    const data = await response.json()
    if (data.error?.code === 'TEXT_TOO_LONG') throw new QueryTooLongError(data.error.message)
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  const page: ImagePage = await response.json()
  if (page.offset !== offset || !Number.isInteger(page.total) || page.total < 0 ||
      typeof page.has_more !== 'boolean' || !Array.isArray(page.results) ||
      (page.has_more && !page.results.length) ||
      page.results.some(photo => !Number.isInteger(photo.id) ||
        typeof photo.thumbnail_url !== 'string' || typeof photo.image_url !== 'string')) {
    throw new Error('Invalid image page')
  }
  if (body && !signal.aborted) {
    recentPages.delete(body)
    const oldest = recentPages.keys().next().value
    if (oldest && recentPages.size >= CACHE_LIMIT) recentPages.delete(oldest)
    recentPages.set(body, { page, expires: Date.now() + CACHE_MS })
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
