import { useState, useEffect, useRef } from 'react'
import { Server, X, Check, Wifi } from 'lucide-react'
import { getApi, getCustomApi, getRenderUrl, setCustomApi } from '../../lib/api'

export default function BackendSettings() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle')
  const [activeUrl, setActiveUrl] = useState(getApi())
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setInput(getCustomApi())
    const refresh = () => setActiveUrl(getApi())
    window.addEventListener('api-url-changed', refresh)
    return () => window.removeEventListener('api-url-changed', refresh)
  }, [])

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    if (open) document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [open])

  async function handleTest() {
    const url = input.trim().replace(/\/$/, '')
    if (!url) return
    setStatus('checking')
    try {
      const ctrl = new AbortController()
      setTimeout(() => ctrl.abort(), 3000)
      await fetch(`${url}/health`, { signal: ctrl.signal })
      setStatus('ok')
    } catch {
      setStatus('fail')
    }
  }

  function handleSave() {
    setCustomApi(input.trim())
    setActiveUrl(getApi())
    setOpen(false)
    setStatus('idle')
  }

  function handleClear() {
    setInput('')
    setCustomApi('')
    setActiveUrl(getApi())
    setStatus('idle')
  }

  const isCustom = Boolean(getCustomApi())

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        title="Backend server"
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
      >
        <Server className="w-3.5 h-3.5" />
        <span className={`hidden sm:inline ${isCustom ? 'text-green-400' : 'text-gray-500'}`}>
          {isCustom ? 'Local' : 'Render'}
        </span>
        {isCustom && <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />}
      </button>

      {open && (
        <div className="absolute right-0 top-10 w-80 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl z-50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Backend Server</span>
            <button onClick={() => setOpen(false)} className="text-gray-500 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Active indicator */}
          <div className="flex items-center gap-2 bg-gray-800 rounded-lg px-3 py-2">
            <Wifi className={`w-3.5 h-3.5 ${isCustom ? 'text-green-400' : 'text-blue-400'}`} />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-gray-400">{isCustom ? 'Using laptop backend' : 'Using Render cloud'}</p>
              <p className="text-xs text-gray-600 truncate">{activeUrl || '(default)'}</p>
            </div>
          </div>

          {/* Custom URL input */}
          <div className="space-y-1.5">
            <label className="text-xs text-gray-400">Laptop / Cloudflare Tunnel URL</label>
            <input
              type="text"
              value={input}
              onChange={e => { setInput(e.target.value); setStatus('idle') }}
              placeholder="https://abc-123.trycloudflare.com"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-blue-500"
            />
            <p className="text-xs text-gray-600">
              Run on laptop: <code className="text-gray-500">cloudflared tunnel --url http://localhost:8000</code>
            </p>
          </div>

          {/* Status feedback */}
          {status === 'ok' && (
            <div className="flex items-center gap-1.5 text-green-400 text-xs">
              <Check className="w-3.5 h-3.5" /> Reachable — ready to save
            </div>
          )}
          {status === 'fail' && (
            <p className="text-xs text-red-400">Could not reach that URL. Is the tunnel running?</p>
          )}
          {status === 'checking' && (
            <p className="text-xs text-yellow-400">Testing connection…</p>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            <button
              onClick={handleTest}
              disabled={!input.trim() || status === 'checking'}
              className="flex-1 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs font-medium disabled:opacity-40"
            >
              Test
            </button>
            <button
              onClick={handleSave}
              disabled={!input.trim()}
              className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-medium disabled:opacity-40"
            >
              Save & Use
            </button>
            {isCustom && (
              <button
                onClick={handleClear}
                className="px-3 py-1.5 bg-red-900/50 hover:bg-red-900 rounded-lg text-xs text-red-400"
                title="Clear — revert to Render"
              >
                Clear
              </button>
            )}
          </div>

          {/* Render fallback note */}
          <p className="text-xs text-gray-600">
            Render fallback: <span className="text-gray-500 break-all">{getRenderUrl() || 'not set'}</span>
          </p>
        </div>
      )}
    </div>
  )
}
