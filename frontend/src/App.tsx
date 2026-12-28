import { useEffect, useRef, useState } from 'react'
import { Compass, Heart, History, Search, SlidersHorizontal } from 'lucide-react'
import { Button, IconButton } from './Button'
import { ConnectionStatus } from './ConnectionStatus'
import { ImageGallery } from './ImageGallery'
import { type Photo, type SearchQuery } from './api'
import { ReferenceTray } from './ReferenceTray'
import type { Rating } from './PhotoActions'
import logo from './luma.svg'
import landscape from './landscape.svg'

const navigation = [
  { name: 'Explore', icon: Compass },
  { name: 'Favorites', icon: Heart },
  { name: 'History', icon: History },
] as const

type Page = typeof navigation[number]['name'] | 'Results'
const suggestions = ['a dog outdoors', 'a blue car', 'snowy mountains', 'city lights', 'surfing']

const emptyQuery: SearchQuery = { text: '', negativeText: '', references: [], imageWeight: 0.5, positive: [], negative: [] }

function SearchBar({ draft, onChange, onSearch }: {
  draft: SearchQuery
  onChange: (draft: SearchQuery) => void
  onSearch: (query: SearchQuery) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const canSearch = !!draft.text.trim() || draft.references.length > 0

  function clearNegative() {
    const next = { ...draft, negativeText: '' }
    onChange(next)
    setExpanded(false)
    if (canSearch && draft.negativeText.trim()) onSearch(next)
  }

  return (
    <form role="search" className="mx-auto max-w-[750px]"
      onSubmit={event => {
        event.preventDefault()
        if (canSearch) onSearch(draft)
      }}>
      <div className="flex items-center gap-1 rounded-photo border border-line bg-white p-2 pl-3 shadow-[0_5px_24px_#15494417] sm:gap-3 sm:pl-4">
        <Search aria-hidden="true" size={20} className="hidden shrink-0 text-muted sm:block" />
        <input type="search" aria-label="Describe an image" placeholder="Describe an image…"
          className="min-w-0 flex-1 rounded-sm py-2" value={draft.text}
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
          className="min-w-0 flex-auto rounded-control border border-line px-3 py-2"
          onChange={event => onChange({ ...draft, negativeText: event.target.value })} />
        <Button variant="quiet" onClick={clearNegative}>Clear</Button>
      </div>
    </form>
  )
}

export default function App() {
  const [page, setPage] = useState<Page>('Explore')
  const [draft, setDraft] = useState(emptyQuery)
  const [query, setQuery] = useState({ ...emptyQuery, submission: 0 })
  const home = page === 'Explore'
  const weightTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(weightTimer.current), [])

  function editDraft(next: SearchQuery) {
    window.clearTimeout(weightTimer.current)
    setDraft(next)
  }

  function changeWeight(percent: number) {
    const next = { ...draft, imageWeight: percent / 100 }
    editDraft(next)
    weightTimer.current = window.setTimeout(() => search(next), 200)
  }

  function search(input: SearchQuery) {
    const next = { ...input, text: input.text.trim(), negativeText: input.negativeText.trim() }
    editDraft(next)
    setQuery(previous => ({ ...next, submission: previous.submission + 1 }))
    setPage('Results')
    window.scrollTo(0, 0)
  }

  function findSimilar(photo: Photo) {
    search({ ...emptyQuery, references: [photo] })
  }

  function toggleReference(photo: Photo) {
    window.clearTimeout(weightTimer.current)
    setDraft(current => {
      const selected = current.references.some(item => item.id === photo.id)
      const references = selected
        ? current.references.filter(item => item.id !== photo.id)
        : [...current.references, photo]
      return { ...current, references }
    })
  }

  function rate(id: number, rating: Rating) {
    setDraft(current => {
      const next = {
        ...current,
        positive: current.positive.filter(value => value !== id),
        negative: current.negative.filter(value => value !== id),
      }
      if (!current[rating].includes(id)) next[rating].push(id)
      return next
    })
  }

  const actions = {
    onSimilar: findSimilar, onToggle: toggleReference, references: draft.references,
    onRate: rate, feedback: page === 'Results' ? draft : undefined,
  }

  function navigate(destination: Page) {
    editDraft(emptyQuery)
    setPage(destination)
  }

  return (
    <div className="mx-auto flex min-h-dvh w-[92%] max-w-[1570px] flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 py-4">
        <div className="flex items-center gap-2 text-[26px] font-bold tracking-tight">
          <img src={logo} alt="" width="34" height="34" /> Luma
        </div>
        <nav aria-label="Main" className="flex w-full justify-between sm:w-auto sm:gap-2">
          {navigation.map(({ name, icon: Icon }) => (
            <Button key={name} variant="quiet" className="max-sm:px-2"
              aria-current={page === name ? 'page' : undefined}
              onClick={() => navigate(name)}>
              <Icon aria-hidden="true" size={18} className="max-[360px]:hidden" />
              {name}
            </Button>
          ))}
        </nav>
      </header>

      <main className="flex-1 pb-10">
        {(home || page === 'Results') && (
          <div className={home ? 'relative isolate overflow-hidden rounded-panel bg-mint px-3 py-8 text-center' : ''}>
            {home && (
              <>
                <img src={landscape} alt="" className="absolute inset-0 -z-10 size-full" />
                <span aria-hidden="true" className="absolute top-[28%] right-[10%] -z-10 size-9 rounded-full bg-sun sm:top-[19%] sm:size-16 lg:size-20" />
                <h1 className="mb-5 text-balance lg:text-[42px]">What do you want to see?</h1>
              </>
            )}
            <SearchBar key={home ? 'explore' : 'results'} draft={draft} onChange={editDraft} onSearch={search} />
            {!home && (
              <div className="mx-auto mt-3 flex max-w-[750px] items-center justify-end gap-4 text-sm">
                <span role="status">{draft.positive.length} liked · {draft.negative.length} disliked</span>
                <Button disabled={!draft.text.trim() && !draft.references.length} onClick={() => search(draft)}>Refine</Button>
              </div>
            )}
            {draft.references.length > 0 && (
              <ReferenceTray photos={draft.references} onRemove={toggleReference}
                onClear={() => editDraft({ ...draft, references: [] })} />
            )}
            {draft.references.length > 0 && draft.text.trim() && (
              <label className="mx-auto mt-2 flex max-w-[750px] items-center gap-3 rounded-control bg-white/95 px-3 text-sm font-semibold tabular-nums">
                Image {Math.round(draft.imageWeight * 100)}%
                <input type="range" min="0" max="100" aria-label="Image weight"
                  className="h-11 min-w-0 flex-1 cursor-pointer accent-brand"
                  value={Math.round(draft.imageWeight * 100)}
                  onChange={event => changeWeight(event.target.valueAsNumber)} />
                Text {100 - Math.round(draft.imageWeight * 100)}%
              </label>
            )}
            {home && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {suggestions.map(text => (
                  <Button key={text} variant="quiet" className="rounded-full bg-white/90 px-3"
                    onClick={() => search({ ...draft, text })}>{text}</Button>
                ))}
              </div>
            )}
          </div>
        )}

        <section className="mt-8">
          {home && <ImageGallery actions={actions} />}
          {page === 'Results' && (
            <ImageGallery key={query.submission} query={query} actions={actions} />
          )}
          {(page === 'Favorites' || page === 'History') && (
            <>
              <h1>{page === 'Favorites' ? 'Favorites' : 'Search history'}</h1>
              <p className="mt-3 text-muted">
                {page === 'Favorites' ? 'Photos you save will appear here.' : 'No saved searches yet.'}
              </p>
              <Button className="mt-5" onClick={() => navigate('Explore')}>Explore photos</Button>
            </>
          )}
        </section>
      </main>
      <ConnectionStatus />
    </div>
  )
}
