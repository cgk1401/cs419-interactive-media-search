import { useEffect, useState } from 'react'
import { Check, Flower, Heart, Plus, RefreshCw, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Button, IconButton } from './Button'
import { getHealth, type Health } from './api'

function ConnectionStatus() {
  const [health, setHealth] = useState<Health | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    let active = true

    getHealth(controller.signal)
      .then(data => { if (active) setHealth(data) })
      .catch(() => { if (active) setFailed(true) })
      .finally(() => clearTimeout(timeout))

    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt])

  return (
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-5 text-sm text-muted">
        <div role="status">
          {health ? (
            <>
              <p className="font-semibold text-brand">Backend connected</p>
              <p className="mt-2">{health.model} · {health.device.toUpperCase()}</p>
              <p>{health.total_images.toLocaleString('en-US')} images indexed</p>
            </>
          ) : failed ? (
            <p>Unable to reach the search engine. Check that FastAPI is running on port 8000.</p>
          ) : (
            <p>Connecting to the search engine…</p>
          )}
        </div>
        {failed && (
          <Button
            variant="secondary"
            onClick={() => { setFailed(false); setAttempt(attempt + 1) }}
          >
            <RefreshCw size={16} /> Retry
          </Button>
        )}
      </footer>
  )
}

// FE02 preview: these interactions only change the sample below.
export default function App() {
  const [reference, setReference] = useState(false)
  const [favorite, setFavorite] = useState(false)
  const [rating, setRating] = useState<'like' | 'dislike' | null>(null)

  return (
    <main className="mx-auto max-w-4xl space-y-section px-5 py-8 sm:px-10 sm:py-12">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Flower className="text-brand" size={32} /> Luma
        </div>
        <small>FE02 · Design system</small>
      </header>

      <section className="grid items-center gap-6 rounded-panel bg-mint p-5 sm:grid-cols-2 sm:p-8">
        <div className="space-y-4">
          <h1>Photo actions</h1>
          <p>Try selecting a reference, saving a favorite and rating the same image.</p>
          <ul className="space-y-1 text-sm" aria-live="polite">
            <li>Reference · {reference ? 'Selected' : 'None'}</li>
            <li>Favorite · {favorite ? 'Saved' : 'Not saved'}</li>
            <li>Feedback · {rating === 'like' ? 'Relevant' : rating === 'dislike' ? 'Not relevant' : 'Unrated'}</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setReference(!reference)}>
              {reference ? 'Remove reference' : 'Add reference'}
            </Button>
            <Button variant="secondary" disabled={!rating} onClick={() => setRating(null)}>
              Reset rating
            </Button>
          </div>
        </div>
        <div className={`relative aspect-5/4 overflow-hidden rounded-photo ${reference ? 'ring-3 ring-brand ring-offset-2' : ''}`}>
          <svg viewBox="0 0 400 320" className="size-full" aria-label="Sunset over mountain ridges" role="img">
            <defs>
              <linearGradient id="sky" x2="0" y2="1">
                <stop stopColor="#bfdfef" />
                <stop offset=".76" stopColor="#fff3d8" />
              </linearGradient>
            </defs>
            <path fill="url(#sky)" d="M0 0h400v320H0z" />
            <circle cx="268" cy="118" r="46" fill="var(--color-sun)" />
            <path fill="#8bc9c2" d="M0 192 94 122 170 175 215 145 260 166 400 78V320H0Z" />
            <path fill="#459994" d="M0 112 160 223 214 199 275 213 400 146V320H0Z" />
            <path fill="#236b68" d="M0 175Q103 197 205 247L400 185V320H0Z" />
            <path fill="#134846" d="M0 310Q240 215 400 240V320H0Z" />
            <path stroke="#325c66" strokeWidth="3" fill="none" d="M117 72q9-1 14 6 4-9 14-10M156 94q7-1 11 5 4-8 10-8" />
          </svg>
          <div className="absolute inset-x-3 top-3 flex justify-between">
            <IconButton label="Use as reference" icon={reference ? Check : Plus}
              aria-pressed={reference} onClick={() => setReference(!reference)} />
            <IconButton label="Save to favorites" icon={Heart} tone="favorite"
              aria-pressed={favorite} onClick={() => setFavorite(!favorite)} />
          </div>
          <div className="absolute right-3 bottom-3 flex gap-1">
            <IconButton label="Relevant" icon={ThumbsUp} aria-pressed={rating === 'like'}
              onClick={() => setRating(rating === 'like' ? null : 'like')} />
            <IconButton label="Not relevant" icon={ThumbsDown} tone="negative" aria-pressed={rating === 'dislike'}
              onClick={() => setRating(rating === 'dislike' ? null : 'dislike')} />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2>Color palette</h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {['bg-ink', 'bg-brand', 'bg-mint', 'bg-sun', 'bg-favorite', 'bg-negative'].map(color => (
            <div key={color} className="text-sm font-semibold capitalize">
              <div className={`mb-2 h-12 rounded-control ${color}`} />
              {color.slice(3)}
            </div>
          ))}
        </div>
        <small>Segoe UI · 4 px spacing scale · 44 px controls</small>
      </section>
      <ConnectionStatus />
    </main>
  )
}
