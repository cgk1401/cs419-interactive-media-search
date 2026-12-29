import { Heart, ThumbsDown, ThumbsUp } from 'lucide-react'
import { IconButton } from './Button'
import type { Photo, SearchQuery } from './api'

export type Rating = 'positive' | 'negative'
export type PhotoActions = {
  onSimilar: (photo: Photo) => void
  onToggle: (photo: Photo) => void
  references: Photo[]
  favorites: number[]
  onFavorite: (id: number) => void
  feedback?: SearchQuery
  onRate: (id: number, rating: Rating) => void
}

export function Ratings({ id, actions }: { id: number; actions: PhotoActions }) {
  if (!actions.feedback) return null
  return (
    <div className="ratings flex justify-center gap-2">
      <IconButton icon={ThumbsUp} label="Like" aria-pressed={actions.feedback.positive.includes(id)}
        onClick={() => actions.onRate(id, 'positive')} />
      <IconButton icon={ThumbsDown} label="Dislike" tone="negative" aria-pressed={actions.feedback.negative.includes(id)}
        onClick={() => actions.onRate(id, 'negative')} />
    </div>
  )
}

export function FavoriteButton({ photo, actions, className }: {
  photo: Photo
  actions: PhotoActions
  className?: string
}) {
  const saved = actions.favorites.includes(photo.id)
  return (
    <IconButton icon={Heart} tone="favorite" className={className}
      label={saved ? 'Remove from favorites' : 'Save to favorites'}
      aria-pressed={saved} onClick={() => actions.onFavorite(photo.id)} />
  )
}
