import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'
import { API_URL, type Photo } from './api'
import { Button, IconButton } from './Button'
import { FavoriteButton, Ratings, type PhotoActions } from './PhotoActions'

function FullImage({ photo }: { photo: Photo }) {
  const viewport = useRef<HTMLDivElement>(null)
  const [zoomed, setZoomed] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useLayoutEffect(() => {
    const box = viewport.current
    if (box && zoomed) {
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
      box.scrollTop = (box.scrollHeight - box.clientHeight) / 2
    }
  }, [zoomed])

  return (
    <>
      <div ref={viewport} className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-ink"
        tabIndex={zoomed ? 0 : undefined} aria-label="Photo viewport"
        onKeyDown={event => {
          if (zoomed && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) event.stopPropagation()
        }}>
        {status === 'loading' && (
          <p role="status" className="absolute inset-0 grid place-items-center text-white">Loading photo…</p>
        )}
        {status === 'error' ? (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <p role="alert" className="text-white">Unable to load the original photo.</p>
            <Button variant="secondary" onClick={() => setStatus('loading')}>Retry</Button>
          </div>
        ) : (
          <img alt={`COCO photo ${photo.id}`} src={API_URL + photo.image_url}
            className={zoomed ? 'size-[200%] max-w-none object-contain' : 'size-full object-contain'}
            onLoad={() => setStatus('ready')} onError={() => setStatus('error')} />
        )}
      </div>
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
        <IconButton label={zoomed ? 'Zoom out' : 'Zoom in'} icon={zoomed ? ZoomOut : ZoomIn}
          disabled={status !== 'ready'} onClick={() => setZoomed(!zoomed)} />
      </div>
    </>
  )
}

type PreviewProps = {
  actions: PhotoActions
  photos: Photo[]
  index: number
  onNavigate: (index: number) => void
  onClose: () => void
}

export function ImagePreview({ photos, index, onNavigate, onClose, actions }: PreviewProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const photo = photos[index]
  const selected = actions.references.some(item => item.id === photo.id)

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  function move(step: number) {
    const next = index + step
    if (next >= 0 && next < photos.length) onNavigate(next)
  }

  return (
    <dialog ref={dialog} aria-label="Photo preview" onClose={onClose}
      className="m-auto h-[90dvh] w-[94vw] max-w-5xl rounded-panel bg-white text-ink backdrop:bg-black/70 open:flex open:flex-col"
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        move(event.key === 'ArrowRight' ? 1 : -1)
      }}>
      <div className="flex items-center justify-between px-3 py-2">
        <div aria-live="polite">
          <strong>COCO #{photo.id}</strong>
          <small className="block sm:ml-3 sm:inline">{index + 1} of {photos.length}</small>
        </div>
        <FavoriteButton photo={photo} actions={actions} className="ml-auto mr-1" />
        <IconButton label="Close preview" icon={X} onClick={() => dialog.current?.close()} />
      </div>
      <FullImage key={photo.id} photo={photo} />
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button onClick={() => actions.onSimilar(photo)}>Find similar</Button>
        <Ratings id={photo.id} actions={actions} />
        <Button variant="secondary" aria-pressed={selected} onClick={() => actions.onToggle(photo)}>
          {selected ? 'Remove reference' : 'Add to query'}
        </Button>
      </div>
      <div className="flex justify-between px-4 py-3">
        <IconButton label="Previous photo" icon={ChevronLeft} disabled={index === 0} onClick={() => move(-1)} />
        <IconButton label="Next photo" icon={ChevronRight} disabled={index === photos.length - 1} onClick={() => move(1)} />
      </div>
    </dialog>
  )
}
