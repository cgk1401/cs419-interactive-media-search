import { Search, Trash2 } from 'lucide-react'
import { Button, IconButton } from './Button'
import { API_URL, type SearchQuery } from './api'

type Props = {
  entries: SearchQuery[]
  onOpen: (query: SearchQuery) => void
  onChange: (entries: SearchQuery[]) => void
}

export function SearchHistory({ entries, onOpen, onChange }: Props) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Search history</h1>
        {!!entries.length && <Button variant="secondary" onClick={() => onChange([])}>Clear history</Button>}
      </div>
      <ul className="mt-4 divide-y divide-line">
        {entries.map((item, index) => (
          <li key={index} className="flex items-center gap-2 py-2">
            <button type="button" onClick={() => onOpen(item)}
              className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-3 rounded-control p-3 text-left hover:bg-mint">
              {!item.references.length && <Search aria-hidden="true" className="history-icon" />}
              {item.references.slice(0, 3).map(photo => (
                <img key={photo.id} className="size-12 rounded-control object-cover" alt={`Reference ${photo.id}`}
                  loading="lazy" src={API_URL + photo.thumbnail_url} />
              ))}
              <span className="min-w-0 flex-1 basis-48 wrap-anywhere">
                <strong>{item.text || 'Similar photos'}</strong>
                <small className="block">
                  {item.references.length} references · {item.positive.length} liked · {item.negative.length} disliked
                  {item.text && item.references.length > 0 && ` · Image ${Math.round(item.imageWeight * 100)}%`}
                  {item.negativeText && ` · Less emphasis on “${item.negativeText}”`}
                </small>
              </span>
            </button>
            <IconButton icon={Trash2} label={`Delete search ${index + 1}`} onClick={() => onChange(entries.filter((_, i) => i !== index))} />
          </li>
        ))}
      </ul>
    </>
  )
}
