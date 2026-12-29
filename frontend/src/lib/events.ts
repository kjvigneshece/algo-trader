import { getApi } from './api'

// Module-level singleton — one SSE connection shared across the whole app.
// Components call subscribe() and get a cleanup function back.

type Listener = (data: unknown) => void

const _listeners = new Map<string, Set<Listener>>()
let _es: EventSource | null = null
let _reconnectTimer: ReturnType<typeof setTimeout> | null = null

const EVENT_TYPES = ['algo', 'positions', 'angel_status'] as const

function _connect() {
  const base = getApi()
  _es = new EventSource(`${base}/api/events/stream`)

  for (const type of EVENT_TYPES) {
    _es.addEventListener(type, (e: Event) => {
      try {
        const data = JSON.parse((e as MessageEvent).data)
        _listeners.get(type)?.forEach(fn => fn(data))
      } catch {}
    })
  }

  _es.onerror = () => {
    _es?.close()
    _es = null
    if (_reconnectTimer) clearTimeout(_reconnectTimer)
    _reconnectTimer = setTimeout(_connect, 3000)
  }
}

export function subscribe(event: string, fn: Listener): () => void {
  if (!_listeners.has(event)) _listeners.set(event, new Set())
  _listeners.get(event)!.add(fn)
  if (!_es) _connect()
  return () => { _listeners.get(event)?.delete(fn) }
}
