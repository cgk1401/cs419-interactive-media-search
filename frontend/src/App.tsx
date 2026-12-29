import { useEffect, useRef, useState } from 'react'
import { CarFront, Compass, Heart, History, MountainSnow, PawPrint, Waves, Building2, CircleHelp, X, Undo2, Redo2, RotateCcw } from 'lucide-react'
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
const suggestions = [
  { text: 'a dog outdoors', icon: PawPrint },
  { text: 'a blue car', icon: CarFront },
  { text: 'snowy mountains', icon: MountainSnow },
  { text: 'city lights', icon: Building2 },
  { text: 'surfing', icon: Waves },
]

function SearchTips() {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <Button variant="quiet" className="tips-btn" aria-label="Search tips" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <CircleHelp size={18} aria-hidden="true" /><span>Search tips</span>
      </Button>
      <dialog ref={dialog} aria-labelledby="tips-title"
        className="m-auto w-[92%] max-w-md rounded-panel p-6 text-ink shadow-xl backdrop:bg-ink/55">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="tips-title">Search tips</h2>
          <Button variant="icon" aria-label="Close tips" onClick={() => dialog.current?.close()}><X size={18} /></Button>
        </div>
        <dl className="tips-list">
          <dt>Describe a scene</dt><dd>Try “a dog running on the beach”. Use the sliders button to reduce emphasis on a word.</dd>
          <dt>Start with a photo</dt><dd>Choose Find similar to start a new search, or use + to combine photos with your description.</dd>
          <dt>Improve your results</dt><dd>Rate a few photos with the thumbs, then choose Refine. The heart saves a photo to Favorites.</dd>
        </dl>
      </dialog>
    </>
  )
}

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
    <div className="app-shell mx-auto flex min-h-dvh flex-col">
      <a href="#photos" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:rounded-control focus:bg-white focus:p-3">
        Skip to {page === 'History' ? 'history' : 'photos'}
      </a>
      <header className="site-header">
        <div className="wordmark">
          <img src={logo} alt="" width="34" height="34" /> Luma
        </div>
        <nav aria-label="Main">
          {navigation.map(({ name, icon: Icon }) => (
            <Button key={name} variant="quiet" className="max-sm:px-2"
              aria-current={page === name || (page === 'Results' && name === 'Explore') ? 'page' : undefined}
              onClick={() => navigate(name)}>
              <Icon aria-hidden="true" size={18} className="max-[360px]:hidden" />
              {name}
            </Button>
          ))}
        </nav>
        <SearchTips />
      </header>

      <main className="flex-1 pb-10">
        {historyFailed && <p role="alert">Search history is only available in this tab.</p>}
        {favoritesFailed && <p role="alert">Favorites are only available in this tab.</p>}
        {(home || page === 'Results' || page === 'Favorites') && (
          <div className={home ? 'hero' : 'search-panel'}>
            {home && (
              <>
                <img src={landscape} alt="" className="hero-art" />
                <h1>What do you want to <em>see?</em></h1>
              </>
            )}
            <RefinementPanel key={page === 'Favorites' ? 'favorites' : 'search'} results={page === 'Results'} draft={draft}
              onChange={next => editDraft({ ...next, positive: [], negative: [] })}
              onSearch={search} onWeight={changeWeight} onRemove={toggleReference}>
              <div className="history-tools mr-auto flex flex-wrap">
                <Button variant="quiet" disabled={!past.length} onClick={() => move(true)}><Undo2 size={16} />Undo</Button>
                <Button variant="quiet" disabled={!future.length} onClick={() => move(false)}><Redo2 size={16} />Redo</Button>
                <Button variant="quiet" onClick={resetFeedback}
                  disabled={!draft.positive.length && !draft.negative.length && !step.input.positive.length && !step.input.negative.length}>
                  <RotateCcw size={15} />Reset
                </Button>
              </div>
            </RefinementPanel>
            {home && (
              <div className="suggestions">
                {suggestions.map(({ text, icon: Icon }) => (
                  <Button key={text} variant="quiet" onClick={() => search({ ...draft, text })}>
                    <Icon size={16} aria-hidden="true" />{text}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        <section className="collection">
          {home && <ImageGallery actions={actions} />}
          {page === 'Results' && (
            <ImageGallery key={submission} query={step.input} actions={actions}
              initial={step.gallery} scrollTop={step.scrollTop} onReady={setGallery} />
          )}
          {page === 'History' && (
            <div id="photos" tabIndex={-1}>
              <SearchHistory entries={history} onOpen={search} onChange={setHistory} />
              {!history.length && (
                <div className="empty-collection">
                  <History size={32} aria-hidden="true" />
                  <h2>No saved searches yet.</h2>
                  <p>Your recent searches and refinements will appear here.</p>
                  <Button onClick={() => navigate('Explore')}>Explore photos</Button>
                </div>
              )}
            </div>
          )}
          {page === 'Favorites' && (
            <>
              <h1>Favorites</h1>
              <div className="mt-4">
                <PhotoGrid photos={favorites.map(photoFromId)} actions={actions} />
                {!favorites.length && (
                  <div className="empty-collection">
                    <Heart size={32} aria-hidden="true" />
                    <h2>No favorites yet</h2>
                    <p>Select the heart on a photo to save it here.</p>
                    <Button onClick={() => navigate('Explore')}>Explore photos</Button>
                  </div>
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
