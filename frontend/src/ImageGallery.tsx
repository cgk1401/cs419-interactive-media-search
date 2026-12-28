import { useEffect, useState } from 'react'
import { ChevronDown, ImageOff } from 'lucide-react'
import { API_URL, getImages, type Photo } from './api'
import { Button } from './Button'

function Thumbnail({ photo }: { photo: Photo }) {
  const [failed, setFailed] = useState(false)
  return (
    <li className="grid aspect-5/4 place-items-center overflow-hidden rounded-photo bg-mint">
      {failed ? (
        <span className="flex flex-col items-center gap-1 text-sm text-muted">
          <ImageOff aria-hidden="true" /> Photo unavailable
        </span>
      ) : (
        <img className="size-full object-cover" loading="lazy" decoding="async"
          src={API_URL + photo.thumbnail_url} alt={`COCO photo ${photo.id}`}
          onError={() => setFailed(true)} />
      )}
    </li>
  )
}

export function ImageGallery() {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [nextOffset, setNextOffset] = useState<number | null>(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    if (status !== 'loading' || nextOffset === null) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    let active = true

    getImages(nextOffset, controller.signal)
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
      .catch(() => { if (active) setStatus('error') })
      .finally(() => clearTimeout(timeout))

    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [nextOffset, status])

  return (
    <>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2>Explore photos</h2>
        <small role="status">
          {total !== null && `${photos.length.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} photos`}
        </small>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {photos.map(photo => <Thumbnail key={photo.id} photo={photo} />)}
      </ul>
      {total === 0 && <p className="text-muted">No photos in the collection.</p>}
      {nextOffset !== null && (
        <div className="mt-6 flex flex-col items-center gap-3">
          {status === 'error' && <p role="alert">Unable to load photos. Check the server and try again.</p>}
          <Button variant="secondary" disabled={status === 'loading'} onClick={() => setStatus('loading')}>
            {status === 'ready' && <ChevronDown aria-hidden="true" size={18} />}
            {status === 'loading' ? 'Loading photos…' : status === 'error' ? 'Retry photos' : 'Load More'}
          </Button>
        </div>
      )}
    </>
  )
}
