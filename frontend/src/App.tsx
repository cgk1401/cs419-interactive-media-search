import { useEffect, useRef, useState } from 'react'
import { Compass, Heart, History } from 'lucide-react'
import { Button } from './Button'
import { ConnectionStatus } from './ConnectionStatus'
import { ImageGallery, PhotoGrid, type GallerySnapshot } from './ImageGallery'
import { type Photo, type SearchQuery } from './api'
import { RefinementPanel } from './RefinementPanel'
import type { Rating } from './PhotoActions'
import { photoFromId, readHistory, useLocalList, validIds } from './storage'
import { SearchHistory } from './SearchHistory'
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

type SearchStep = { input: SearchQuery; gallery?: GallerySnapshot; scrollTop: number }

function restoreSearch() {
  try {
    return readHistory(JSON.parse(sessionStorage.getItem('luma.active') ?? '[]'))[0]
  } catch {
    return undefined
  }
}

export default function App() {
  const [favorites, setFavorites, favoritesFailed] = useLocalList<number>('luma.favorites.v1',
    data => validIds(data) ? [...new Set(data)] : [])
  const [history, setHistory, historyFailed] = useLocalList('luma.history.v1', readHistory)
  const [restored] = useState(restoreSearch)
  const [page, setPage] = useState<Page>(restored ? 'Results' : 'Explore')
  const [draft, setDraft] = useState(restored ?? emptyQuery)
  const [step, setStep] = useState<SearchStep>({ input: restored ?? emptyQuery, scrollTop: 0 })
  const [submission, setSubmission] = useState(0)
  const [gallery, setGallery] = useState<GallerySnapshot>()
  const [past, setPast] = useState<SearchStep[]>([])
  const [future, setFuture] = useState<SearchStep[]>([])
  const home = page === 'Explore'
  const weightTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(weightTimer.current), [])
  useEffect(() => {
    try {
      if (page === 'Results') sessionStorage.setItem('luma.active', JSON.stringify([step.input]))
      else sessionStorage.removeItem('luma.active')
    } catch {
      // Browsers may disable storage. In-session navigation still works.
    }
  }, [page, step])

  function editDraft(next: SearchQuery) {
    window.clearTimeout(weightTimer.current)
    setFuture([])
    setDraft(next)
  }

  function changeWeight(percent: number) {
    const next = { ...draft, positive: [], negative: [], imageWeight: percent / 100 }
    editDraft(next)
    weightTimer.current = window.setTimeout(() => search(next), 200)
  }

  function snapshot(): SearchStep {
    return { input: step.input, gallery, scrollTop: window.scrollY }
  }

  function show(next: SearchStep) {
    window.clearTimeout(weightTimer.current)
    setStep(next)
    setGallery(next.gallery)
    setDraft(next.input)
    setSubmission(value => value + 1)
    setPage('Results')
  }

  function move(back: boolean) {
    const source = back ? past : future
    const next = source.at(-1)
    if (!next) return
    const current = snapshot()
    setPast(back ? past.slice(0, -1) : [...past, current])
    setFuture(back ? [...future, current] : future.slice(0, -1))
    show(next)
  }

  function search(input: SearchQuery) {
    const next = { ...input, text: input.text.trim(), negativeText: input.negativeText.trim() }
    setHistory(items => [next, ...items.filter(item => JSON.stringify(item) !== JSON.stringify(next))])
    setPast(page === 'Results' ? [...past, snapshot()] : [])
    setFuture([])
    show({ input: next, scrollTop: 0 })
  }

  function resetFeedback() {
    const clean = { ...draft, positive: [], negative: [] }
    if (step.input.positive.length || step.input.negative.length) {
      search({ ...step.input, positive: [], negative: [] })
    }
    editDraft(clean)
  }

  function findSimilar(photo: Photo) {
    search({ ...emptyQuery, references: [photo] })
  }

  function toggleReference(photo: Photo) {
    window.clearTimeout(weightTimer.current)
    setFuture([])
    setDraft(current => {
      const selected = current.references.some(item => item.id === photo.id)
      const references = selected
        ? current.references.filter(item => item.id !== photo.id)
        : [...current.references, photo]
      return { ...current, references, positive: [], negative: [] }
    })
  }

  function rate(id: number, rating: Rating) {
    window.clearTimeout(weightTimer.current)
    setFuture([])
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

  function toggleFavorite(id: number) {
    setFavorites(ids => ids.includes(id) ? ids.filter(item => item !== id) : [id, ...ids])
  }

  const actions = {
    favorites, onFavorite: toggleFavorite,
    onSimilar: findSimilar, onToggle: toggleReference, references: draft.references,
    onRate: rate, feedback: page === 'Results' ? draft : undefined,
  }

  function navigate(destination: Page) {
    editDraft(emptyQuery)
    setPage(destination)
  }

  return (
    <div className="mx-auto flex min-h-dvh w-[92%] max-w-[1570px] flex-col">
      <a href="#photos" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:rounded-control focus:bg-white focus:p-3">
        Skip to {page === 'History' ? 'history' : 'photos'}
      </a>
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
        {historyFailed && <p role="alert">Search history is only available in this tab.</p>}
        {favoritesFailed && <p role="alert">Favorites are only available in this tab.</p>}
        {(home || page === 'Results' || page === 'Favorites') && (
          <div className={home ? 'relative isolate overflow-hidden rounded-panel bg-mint px-3 py-8 text-center' : ''}>
            {home && (
              <>
                <img src={landscape} alt="" className="absolute inset-0 -z-10 size-full" />
                <span aria-hidden="true" className="absolute top-[28%] right-[10%] -z-10 size-9 rounded-full bg-sun sm:top-[19%] sm:size-16 lg:size-20" />
                <h1 className="mb-5 text-balance lg:text-[42px]">What do you want to see?</h1>
              </>
            )}
            <RefinementPanel key={page === 'Favorites' ? 'favorites' : 'search'} results={page === 'Results'} draft={draft}
              onChange={next => editDraft({ ...next, positive: [], negative: [] })}
              onSearch={search} onWeight={changeWeight} onRemove={toggleReference}>
              <div className="mr-auto flex flex-wrap">
                <Button variant="quiet" disabled={!past.length} onClick={() => move(true)}>Undo</Button>
                <Button variant="quiet" disabled={!future.length} onClick={() => move(false)}>Redo</Button>
                <Button variant="quiet" onClick={resetFeedback}
                  disabled={!draft.positive.length && !draft.negative.length && !step.input.positive.length && !step.input.negative.length}>
                  Reset
                </Button>
              </div>
            </RefinementPanel>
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

        <section id="photos" tabIndex={-1} className="mt-8">
          {home && <ImageGallery actions={actions} />}
          {page === 'Results' && (
            <ImageGallery key={submission} query={step.input} actions={actions}
              initial={step.gallery} scrollTop={step.scrollTop} onReady={setGallery} />
          )}
          {page === 'History' && <SearchHistory entries={history} onOpen={search} onChange={setHistory} />}
          {page === 'Favorites' && (
            <>
              <h1>Favorites</h1>
              <div className="mt-4">
                <PhotoGrid photos={favorites.map(photoFromId)} actions={actions} />
                {!favorites.length && (
                  <>
                    <p className="text-muted">Photos you save will appear here.</p>
                    <Button className="mt-5" onClick={() => navigate('Explore')}>Explore photos</Button>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </main>
      <ConnectionStatus />
    </div>
  )
}
