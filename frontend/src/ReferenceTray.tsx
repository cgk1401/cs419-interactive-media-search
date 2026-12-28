import { X } from 'lucide-react'
import { API_URL, type Photo } from './api'
import { Button } from './Button'

type TrayProps = {
  photos: Photo[]
  onRemove: (photo: Photo) => void
  onClear: () => void
}

export function ReferenceTray({ photos, onRemove, onClear }: TrayProps) {
  return (
    <div className="mx-auto mt-3 flex max-w-[750px] flex-wrap items-center gap-2 rounded-photo bg-white/95 p-2">
      <span className="px-2 text-sm font-semibold">References ({photos.length})</span>
      {photos.map(photo => (
        <button key={photo.id} type="button" className="relative cursor-pointer rounded-control"
          aria-label={`Remove reference ${photo.id}`} onClick={() => onRemove(photo)}>
          <img src={API_URL + photo.thumbnail_url} alt="" className="size-16 rounded-control object-cover" />
          <X aria-hidden="true" size={20} className="absolute right-1 top-1 rounded-full bg-white p-0.5" />
        </button>
      ))}
      <Button variant="quiet" className="ml-auto" onClick={onClear}>Clear all</Button>
    </div>
  )
}
