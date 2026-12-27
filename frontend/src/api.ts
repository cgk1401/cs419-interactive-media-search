export const API_URL = 'http://127.0.0.1:8000'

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
