import { useEffect, useState, type ReactNode } from 'react'
import { Search, SlidersHorizontal } from 'lucide-react'
import { Button, IconButton } from './Button'
import type { Photo, SearchQuery } from './api'
import { ReferenceTray } from './ReferenceTray'

export function RefinementPanel({ draft, onChange, onSearch, onWeight, onRemove, results, children }: {
  results: boolean
  onWeight: (percent: number) => void
  onRemove: (photo: Photo) => void
  children?: ReactNode
  draft: SearchQuery
  onChange: (draft: SearchQuery) => void
  onSearch: (query: SearchQuery) => void
}) {
  const [expanded, setExpanded] = useState(!!draft.negativeText)
  useEffect(() => {
    if (draft.negativeText) setExpanded(true)
  }, [draft.negativeText])
  const canSearch = !!draft.text.trim() || draft.references.length > 0

  function clearNegative() {
    const next = { ...draft, positive: [], negative: [], negativeText: '' }
    onChange(next)
    setExpanded(false)
    if (canSearch && draft.negativeText.trim()) onSearch(next)
  }

  return (
    <section aria-label="Query refinement" className={results ? "mx-auto max-w-4xl rounded-panel bg-mint p-3 sm:p-5" : ""}>
      <form role="search" className="mx-auto max-w-[750px]"
        onSubmit={event => {
          event.preventDefault()
          if (canSearch) onSearch(draft)
        }}>
        <div className="flex items-center gap-1 rounded-photo border border-line bg-white p-2 pl-3 shadow-[0_5px_24px_#15494417] sm:gap-3 sm:pl-4">
          <Search aria-hidden="true" size={20} className="hidden shrink-0 text-muted sm:block" />
          <input type="search" aria-label="Describe an image" placeholder="Describe an image…"
            className="min-h-control min-w-0 flex-1 rounded-sm py-2" value={draft.text}
            onChange={event => onChange({ ...draft, text: event.target.value })} />
          <IconButton label="Reduce emphasis" icon={SlidersHorizontal} className="shadow-none"
            aria-expanded={expanded} aria-controls="negative-search" aria-pressed={!!draft.negativeText}
            onClick={() => setExpanded(!expanded)} />
          <Button type="submit">Search</Button>
        </div>
        <div id="negative-search" hidden={!expanded}
          className="mt-2 flex flex-wrap items-center gap-2 rounded-control border border-line bg-white p-2 text-sm">
          <label htmlFor="negative-text" className="px-1 font-semibold">Reduce emphasis on</label>
          <input id="negative-text" value={draft.negativeText} placeholder="e.g. train"
            className="min-h-control min-w-0 flex-auto rounded-control border border-muted px-3 py-2 text-base"
            onChange={event => onChange({ ...draft, negativeText: event.target.value })} />
          <Button variant="quiet" onClick={clearNegative}>Clear</Button>
        </div>
      </form>
      {draft.references.length > 0 && (
        <ReferenceTray photos={draft.references} onRemove={onRemove}
          onClear={() => onChange({ ...draft, references: [] })} />
      )}
      {draft.references.length > 0 && draft.text.trim() && (
        <label className="mx-auto mt-2 flex max-w-[750px] items-center gap-3 rounded-control bg-white/95 px-3 text-sm font-semibold tabular-nums">
          Image {Math.round(draft.imageWeight * 100)}%
          <input type="range" min="0" max="100" aria-label="Image weight"
            aria-valuetext={`Image ${Math.round(draft.imageWeight * 100)}%, text ${100 - Math.round(draft.imageWeight * 100)}%`}
            className="h-11 min-w-0 flex-1 cursor-pointer accent-brand"
            value={Math.round(draft.imageWeight * 100)}
            onChange={event => onWeight(event.target.valueAsNumber)} />
          Text {100 - Math.round(draft.imageWeight * 100)}%
        </label>
      )}
      {results && (
        <div className="mx-auto mt-3 flex max-w-[750px] flex-wrap items-center justify-end gap-2 text-sm">
          {children}
          <span role="status">{draft.positive.length} liked · {draft.negative.length} disliked</span>
          <Button disabled={!draft.text.trim() && !draft.references.length} onClick={() => onSearch(draft)}>Refine</Button>
        </div>
      )}
    </section>
  )
}
