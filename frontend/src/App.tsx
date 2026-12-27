import { useEffect, useState } from 'react'
import { Flower, RefreshCw } from 'lucide-react'
import { getHealth, type Health } from './api'

export default function App() {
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
    <main className="grid min-h-screen place-items-center bg-teal-50 p-5 text-slate-900">
      <section className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Flower className="text-emerald-700" size={32} /> Luma
        </h1>
        <div role="status" className="mt-6">
          {health ? (
            <>
              <p className="font-semibold text-emerald-700">Backend connected</p>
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
          <button
            className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-white hover:bg-emerald-800"
            onClick={() => { setFailed(false); setAttempt(attempt + 1) }}
          >
            <RefreshCw size={16} /> Retry
          </button>
        )}
      </section>
    </main>
  )
}
