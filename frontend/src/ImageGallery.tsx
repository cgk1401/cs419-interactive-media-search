import { useEffect, useState } from 'react'
import { ChevronDown, ImageOff } from 'lucide-react'
import { API_URL, getImages, QueryTooLongError, type Photo } from './api'
import { Button } from './Button'
import { ImagePreview } from './ImagePreview'

function Thumbnail({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const [failed, setFailed] = useState(false)
  return (
    <li className="grid aspect-5/4 place-items-center rounded-photo bg-mint">
      {failed ? (
        <span className="flex flex-col items-center gap-1 text-sm text-muted">
          <ImageOff aria-hidden="true" /> Photo unavailable
        </span>
      ) : (
        <button type="button" aria-haspopup="dialog" onClick={onOpen}
          className="relative size-full cursor-zoom-in overflow-hidden rounded-photo">
          <img className="absolute inset-0 size-full object-cover" loading="lazy" decoding="async"
            src={API_URL + photo.thumbnail_url} alt={`COCO photo ${photo.id}`}
            onError={() => setFailed(true)} />
        </button>
      )}
    </li>
  )
}

export function ImageGallery({ query }: { query?: string }) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [preview, setPreview] = useState<number | null>(null)
  const [total, setTotal] = useState<number | null>(null)
  const [nextOffset, setNextOffset] = useState<number | null>(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'too-long'>('loading')

  useEffect(() => {
    if (status !== 'loading' || nextOffset === null) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), query ? 30000 : 10000)
    let active = true

    getImages(nextOffset, controller.signal, query)
      .then(page => {
        if (!active) return
        setPhotos(previous => {
          const byId = new Map(previous.map(photo => [photo.id, photo]))
          for (const photo of page.results) byId.set(photo.id, photo)
          return Array.from(byId.values())
        })
        setTotal(page.total)
        // Pagination counts server rows, including any duplicate IDs.
        setNextOffset(page.has_more ? page.offset + page.results.length : null)
        setStatus('ready')
      })
      .catch(error => {
        if (active) setStatus(error instanceof QueryTooLongError ? 'too-long' : 'error')
      })
      .finally(() => clearTimeout(timeout))

    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [nextOffset, query, status])

  return (
    <>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        {query ? <h1 className="min-w-0 wrap-anywhere text-xl sm:text-2xl">Search results for “{query}”</h1>
          : <h2>Explore photos</h2>}
        <small role="status">
          {total !== null && `${photos.length.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} photos`}
        </small>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {photos.map((photo, index) => (
          <Thumbnail key={photo.id} photo={photo} onOpen={() => setPreview(index)} />
        ))}
      </ul>
      {preview !== null && (
        <ImagePreview photos={photos} index={preview} onNavigate={setPreview}
          onClose={() => setPreview(null)} />
      )}
      {total === 0 && <p className="text-muted">{query ? 'No matching photos.' : 'No photos in the collection.'}</p>}
      {status === 'too-long' && <p role="alert">Please shorten your description and search again.</p>}
      {nextOffset !== null && status !== 'too-long' && (
        <div className="mt-6 flex flex-col items-center gap-3">
          {status === 'error' && <p role="alert">Unable to load photos. Check the server and try again.</p>}
          <Button variant="secondary" disabled={status === 'loading'} onClick={() => setStatus('loading')}>
            {status === 'ready' && <ChevronDown aria-hidden="true" size={18} />}
            {status === 'loading' && (query && !photos.length ? 'Searching…' : 'Loading photos…')}
            {status === 'error' && 'Retry photos'}
            {status === 'ready' && 'Load More'}
          </Button>
        </div>
      )}
    </>
  )
}
