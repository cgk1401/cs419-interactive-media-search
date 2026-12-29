import { useEffect, useLayoutEffect, useState } from 'react'
import { Check, ChevronDown, Grid2X2, Grid3X3, ImageOff, LoaderCircle, Plus, RefreshCw, ScanSearch, SearchX } from 'lucide-react'
import { API_URL, getImages, QueryTooLongError, type Photo, type SearchQuery } from './api'
import { Button, IconButton } from './Button'
import { ImagePreview } from './ImagePreview'
import { FavoriteButton, Ratings, type PhotoActions } from './PhotoActions'

function Thumbnail({ photo, onOpen, actions, first }: {
  photo: Photo; onOpen: () => void; actions: PhotoActions; first: boolean
}) {
  const [failed, setFailed] = useState(false)
  const selected = actions.references.some(item => item.id === photo.id)
  return (
    <div className="photo-tile relative grid aspect-5/4 place-items-center rounded-photo bg-mint">
      {failed ? (
        <button type="button" onClick={() => setFailed(false)}
          aria-label={`Retry loading photo ${photo.id}`}
          className="flex size-full cursor-pointer flex-col items-center justify-center gap-1 rounded-photo text-sm hover:bg-line">
          <ImageOff aria-hidden="true" size={20} />
          <span>Photo unavailable</span>
          <span className="font-semibold text-brand-dark underline">Retry</span>
        </button>
      ) : (
        <button type="button" aria-haspopup="dialog" aria-label={`Preview COCO photo ${photo.id}`} onClick={onOpen}
          className="relative size-full cursor-zoom-in overflow-hidden rounded-photo">
          <img className="absolute inset-0 size-full object-cover" loading={first ? 'eager' : 'lazy'}
            fetchPriority={first ? 'high' : 'auto'} decoding="async"
            src={API_URL + photo.thumbnail_url} alt={`COCO photo ${photo.id}`}
            onError={() => setFailed(true)} />
        </button>
      )}
      {!failed && (
        <>
          <IconButton icon={selected ? Check : Plus} label={selected ? 'Remove reference' : 'Add to query'}
            aria-pressed={selected} className="absolute top-2 left-2" onClick={() => actions.onToggle(photo)} />
          <FavoriteButton photo={photo} actions={actions} className="absolute top-2 right-2" />
          <IconButton icon={ScanSearch} label="Find similar" className="absolute bottom-2 right-2"
            onClick={() => actions.onSimilar(photo)} />
        </>
      )}
    </div>
  )
}

export function PhotoGrid({ photos, actions, loading = false, large = false }: {
  photos: Photo[]
  actions: PhotoActions
  loading?: boolean
  large?: boolean
}) {
  const [preview, setPreview] = useState<number | null>(null)
  const active = preview === null ? null : Math.min(preview, photos.length - 1)
  useEffect(() => {
    if (preview !== null && preview >= photos.length) setPreview(photos.length ? photos.length - 1 : null)
  }, [photos.length, preview])
  return (
    <>
      <ul id="photos" tabIndex={-1} aria-label="Photo gallery" aria-busy={loading}
        className={`photo-grid grid ${large ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'}`}>
        {photos.map((photo, index) => (
          <li key={photo.id} aria-label={`Photo ${photo.id}`} className="space-y-2">
            <Thumbnail photo={photo} first={index === 0} onOpen={() => setPreview(index)} actions={actions} />
            <Ratings id={photo.id} actions={actions} />
          </li>
        ))}
        {loading && !photos.length && Array.from({ length: 12 }, (_, index) => (
          <li key={index} aria-hidden="true" className="aspect-5/4 rounded-photo bg-mint motion-safe:animate-pulse" />
        ))}
      </ul>
      {active !== null && active >= 0 && (
        <ImagePreview photos={photos} index={active} onNavigate={setPreview} actions={actions}
          onClose={() => setPreview(null)} />
      )}
    </>
  )
}

export type GallerySnapshot = { photos: Photo[]; total: number; nextOffset: number | null }

type GalleryProps = {
  actions: PhotoActions
  query?: SearchQuery
  initial?: GallerySnapshot
  scrollTop?: number
  onReady?: (snapshot: GallerySnapshot) => void
}

export function ImageGallery({ query, actions, initial, scrollTop, onReady }: GalleryProps) {
  const [large, setLarge] = useState(() => {
    try { return localStorage.getItem('luma.grid') === 'large' } catch { return false }
  })
  function chooseSize(value: boolean) {
    setLarge(value)
    try { localStorage.setItem('luma.grid', value ? 'large' : 'compact') } catch { /* Storage is optional. */ }
  }
  const [photos, setPhotos] = useState<Photo[]>(initial?.photos ?? [])
  const [total, setTotal] = useState<number | null>(initial?.total ?? null)
  const [nextOffset, setNextOffset] = useState<number | null>(initial ? initial.nextOffset : 0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'timeout' | 'too-long'>(initial ? 'ready' : 'loading')
  const loading = status === 'loading'
  const canRetry = status === 'error' || status === 'timeout'

  useLayoutEffect(() => {
    if (scrollTop !== undefined) window.scrollTo(0, scrollTop)
  }, [scrollTop])

  useLayoutEffect(() => {
    if (status === 'ready' && total !== null) onReady?.({ photos, total, nextOffset })
  }, [photos, total, nextOffset, status, onReady])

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
        if (!active) return
        if (controller.signal.aborted) setStatus('timeout')
        else setStatus(error instanceof QueryTooLongError ? 'too-long' : 'error')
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
      <div className="gallery-bar">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          {query ? <h1 className="min-w-0 wrap-anywhere text-xl sm:text-2xl">
            {query.text ? `Search results for “${query.text}”` : 'Similar photos'}
            {query.negativeText && <small className="ml-2 font-normal tracking-normal">Less emphasis on “{query.negativeText}”</small>}
            {query.references.length > 0 && (
              <small className="ml-2 font-normal tracking-normal">
                {query.references.length} reference{query.references.length === 1 ? '' : 's'}
              </small>
            )}
          </h1>
            : <h2>Explore photos</h2>}
          <small role="status" className="flex items-center gap-2">
            {loading && <LoaderCircle size={16} aria-hidden="true" className="motion-safe:animate-spin" />}
            {loading && (photos.length ? 'Loading more photos…' : query ? 'Searching…' : 'Loading photos…')}
            {!loading && total !== null && `${photos.length.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} photos`}
          </small>
        </div>
        <div className="grid-tools" role="group" aria-label="Thumbnail size">
          <IconButton label="Large thumbnails" icon={Grid2X2} aria-pressed={large} onClick={() => chooseSize(true)} />
          <IconButton label="Compact thumbnails" icon={Grid3X3} aria-pressed={!large} onClick={() => chooseSize(false)} />
        </div>
      </div>
      <PhotoGrid photos={photos} actions={actions} loading={loading} large={large} />
      {status === 'ready' && !photos.length && (
        <div role="status" className="flex flex-col items-center gap-2 rounded-panel bg-mint px-4 py-10 text-center">
          <SearchX aria-hidden="true" size={32} className="text-brand" />
          <h2>{query ? 'No matching photos' : 'No photos in the collection'}</h2>
          <p className="text-muted">{query ? 'Try a shorter description or different keywords.' : 'Check that the image index contains photos.'}</p>
          {!query && (
            <Button variant="secondary" onClick={() => {
              setNextOffset(0)
              setTotal(null)
              setStatus('loading')
            }}>Reload collection</Button>
          )}
        </div>
      )}
      {status === 'too-long' && <p role="alert">Please shorten your description and search again.</p>}
      {nextOffset !== null && status !== 'too-long' && (!loading || photos.length > 0) && (
        <div className="mt-6 flex flex-col items-center gap-3">
          {canRetry && (
            <p role="alert" className="text-center text-negative">
              {status === 'timeout' ? 'The request timed out.' : 'Unable to load photos. Check your connection and try again.'}
            </p>
          )}
          <Button variant="secondary" disabled={loading} onClick={() => setStatus('loading')}>
            {status === 'ready' && <ChevronDown aria-hidden="true" size={18} />}
            {loading && 'Loading more photos…'}
            {canRetry && <><RefreshCw aria-hidden="true" size={16} /> Retry photos</>}
            {status === 'ready' && 'Load More'}
          </Button>
        </div>
      )}
    </>
  )
}
