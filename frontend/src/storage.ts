import { useEffect, useState } from 'react'
import type { Photo, SearchQuery } from './api'

export function photoFromId(id: number): Photo {
  const url = `/images/${id}`
  return { id, image_url: url, thumbnail_url: url + '?size=thumb' }
}

export function validIds(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(Number.isSafeInteger)
}

export function validQuery(value: SearchQuery) {
  return value && typeof value.text === 'string' && typeof value.negativeText === 'string'
    && typeof value.imageWeight === 'number' && value.imageWeight >= 0 && value.imageWeight <= 1
    && Array.isArray(value.references) && value.references.every(photo => Number.isSafeInteger(photo?.id))
    && (value.text.trim() || value.references.length) && validIds(value.positive) && validIds(value.negative)
}

export function useLocalList<T>(key: string, parse: (data: unknown) => T[]) {
  const [items, setItems] = useState<T[]>(() => {
    try {
      return parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
    } catch {
      return []
    }
  })
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(items))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [items, key])
  return [items, setItems, failed] as const
}

export function readHistory(data: unknown): SearchQuery[] {
  if (!Array.isArray(data)) return []
  return data.filter(validQuery).map((query: SearchQuery) => ({
    ...query, references: query.references.map(photo => photoFromId(photo.id)),
  }))
}
