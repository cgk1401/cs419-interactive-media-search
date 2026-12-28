import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from './Button'
import { getHealth, type Health } from './api'

export function ConnectionStatus() {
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
