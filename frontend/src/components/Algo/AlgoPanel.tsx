import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Play, Square, Wifi, WifiOff, Bot, AlertCircle, Settings } from 'lucide-react'
import type { AlgoConfig, AlgoStatus } from '../../types'
import { getAngelOneCreds, hasAngelOneCreds, get as getSetting, loadFromServer } from '../../lib/settings'
import { getApi } from '../../lib/api'
import { useOrders } from '../../hooks/useOrders'
import { subscribe } from '../../lib/events'

const API = getApi

const LS = {
  get: (k: string, def: string) => { try { return localStorage.getItem(`algo_${k}`) ?? def } catch { return def } },
  set: (k: string, v: string) => { try { localStorage.setItem(`algo_${k}`, v) } catch {} },
}

export default function AlgoPanel() {
  const [mode, setMode] = useState<'paper' | 'live'>(() => LS.get('mode', 'paper') as 'paper' | 'live')
  const [symbol, setSymbol] = useState(() => LS.get('symbol', 'NIFTY'))
  const [symbolSearch, setSymbolSearch] = useState('')
  const [searchResults, setSearchResults] = useState<{ symbol: string; type: string }[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const symbolRef = useRef<HTMLDivElement>(null)
  const [quantity, setQuantity] = useState(() => Number(LS.get('quantity', '1')))
  const [minConfidence, setMinConfidence] = useState(() => Number(LS.get('minConf', '65')))
  const [timeframe, setTimeframe] = useState(() => LS.get('timeframe', '5m'))
  const [validity, setValidity] = useState<'DAY' | 'CNC' | 'auto'>(() => LS.get('validity', 'DAY') as 'DAY' | 'CNC' | 'auto')
  const [sessions, setSessions] = useState<AlgoStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  // Angel One state (credentials come from Settings page)
  const [angelConnected, setAngelConnected] = useState(false)
  const [angelLoading, setAngelLoading] = useState(false)

  const { refresh: refreshPositions } = useOrders()

  // Sessions for the current symbol (there can be both paper + live at once)
  const symbolSessions = sessions.filter(s => s.symbol === symbol.toUpperCase())
  const paperSession = symbolSessions.find(s => s.mode === 'paper')
  const liveSession  = symbolSessions.find(s => s.mode === 'live')
  const currentSession = mode === 'paper' ? paperSession : liveSession
  const isRunning = currentSession?.running ?? false

  async function fetchStatus() {
    try {
      const r = await fetch(`${API()}/api/algo/status`)
      const data = await r.json()
      setSessions(data.sessions || [])
    } catch { /* ignore */ }
  }

  async function fetchAngelStatus() {
    try {
      const r = await fetch(`${API()}/api/algo/angelone/status`)
      const data = await r.json()
      setAngelConnected(data.connected ?? false)
    } catch { /* ignore */ }
  }

  useEffect(() => {
    // Initial load — SSE will push subsequent updates
    fetchStatus()
    fetchAngelStatus()
    loadFromServer().then(() => {
      const sym = getSetting('DEFAULT_SYMBOL')
      if (sym) { setSymbol(sym); LS.set('symbol', sym) }
      const qty = getSetting('DEFAULT_QTY')
      if (qty && +qty > 0) { setQuantity(+qty); LS.set('quantity', qty) }
      const interval = getSetting('DEFAULT_INTERVAL')
      if (interval) { setTimeframe(interval); LS.set('timeframe', interval) }
      const conf = getSetting('DEFAULT_CONFIDENCE')
      if (conf && +conf > 0) { setMinConfidence(+conf); LS.set('minConf', conf) }
    })

    const onSettingsChange = () => fetchAngelStatus()
    window.addEventListener('settings-changed', onSettingsChange)

    // Live push: algo status changes (new order, signal, start/stop)
    const unsubAlgo = subscribe('algo', (data: any) => {
      if (data?.sessions) setSessions(data.sessions)
    })

    // Live push: Angel One connect/disconnect
    const unsubAngel = subscribe('angel_status', (data: any) => {
      if (typeof data?.connected === 'boolean') setAngelConnected(data.connected)
    })

    // Live push: when algo places any order, also refresh positions tab immediately
    const unsubPositions = subscribe('positions', () => {
      refreshPositions()
    })

    return () => {
      window.removeEventListener('settings-changed', onSettingsChange)
      unsubAlgo()
      unsubAngel()
      unsubPositions()
    }
  }, [])

  // Persist form state to localStorage so it survives page reloads
  useEffect(() => { LS.set('mode', mode) }, [mode])
  useEffect(() => { LS.set('symbol', symbol) }, [symbol])
  useEffect(() => { LS.set('quantity', String(quantity)) }, [quantity])
  useEffect(() => { LS.set('minConf', String(minConfidence)) }, [minConfidence])
  useEffect(() => { LS.set('timeframe', timeframe) }, [timeframe])
  useEffect(() => { LS.set('validity', validity) }, [validity])

  useEffect(() => {
    const q = symbolSearch.trim().toUpperCase()
    if (!q) { setSearchResults([]); return }
    const t = setTimeout(() => {
      fetch(`${API()}/api/market/search?q=${encodeURIComponent(q)}`)
        .then(r => r.json())
        .then(d => setSearchResults(Array.isArray(d) ? d.slice(0, 8) : []))
        .catch(() => setSearchResults([]))
    }, 250)
    return () => clearTimeout(t)
  }, [symbolSearch])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (symbolRef.current && !symbolRef.current.contains(e.target as Node)) {
        setSearchOpen(false)
        setSymbolSearch('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  async function handleStart() {
    setLoading(true)
    setStartError(null)
    try {
      const config: AlgoConfig = {
        symbol: symbol.toUpperCase(),
        mode,
        broker: mode === 'live' ? 'angel_one' : 'paper',
        interval: timeframe,
        quantity,
        min_confidence: minConfidence,
        validity,
      }
      const r = await fetch(`${API()}/api/algo/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      })
      const data = await r.json()
      if (data.status === 'rejected') {
        setStartError(data.reason)
        return
      }
      await fetchStatus()
      // SSE will push future status changes automatically
    } finally {
      setLoading(false)
    }
  }

  async function handleStop() {
    setLoading(true)
    try {
      await fetch(`${API()}/api/algo/stop/${symbol.toUpperCase()}?mode=${mode}`, { method: 'POST' })
      await fetchStatus()
    } finally {
      setLoading(false)
    }
  }

  async function handleAngelOneConnect() {
    setAngelLoading(true)
    try {
      const creds = getAngelOneCreds()
      const r = await fetch(`${API()}/api/algo/angelone/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creds),
      })
      const data = await r.json()
      setAngelConnected(data.success ?? false)
      if (!data.success && data.error) setStartError(data.error)
    } finally {
      setAngelLoading(false)
    }
  }

  return (
    <div className="p-3 space-y-3 text-xs">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Bot className="w-4 h-4 text-purple-400" />
        <span className="text-sm font-semibold text-white">Algo Trading</span>
        <span className="ml-auto text-gray-500 text-xs">AI-driven auto orders</span>
      </div>

      {/* Mode tabs: Paper / Live */}
      <div className="flex gap-1 bg-gray-800 rounded-lg p-1">
        <button
          onClick={() => setMode('paper')}
          className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${mode === 'paper' ? 'bg-gray-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
        >
          Paper
        </button>
        <button
          onClick={() => setMode('live')}
          className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${mode === 'live' ? 'bg-orange-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
        >
          Angel One Live
        </button>
      </div>

      {/* Angel One not connected notice */}
      {mode === 'live' && !angelConnected && (
        <div className="flex items-start gap-2 bg-yellow-900/30 border border-yellow-700/40 rounded-lg px-2.5 py-2 text-yellow-300 text-xs">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>Connect Angel One below to enable live order execution. Orders run as paper until connected.</span>
        </div>
      )}

      {/* Settings */}
      <div className="bg-gray-800 rounded-lg p-2.5 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-gray-500 block mb-0.5">Symbol</label>
            <div ref={symbolRef} className="relative">
              <input
                type="text"
                value={searchOpen ? symbolSearch : symbol}
                onChange={e => {
                  setSymbolSearch(e.target.value.toUpperCase())
                  setSearchOpen(true)
                }}
                onFocus={() => { setSearchOpen(true); setSymbolSearch('') }}
                className="w-full bg-gray-700 rounded px-2 py-1 text-white uppercase"
                placeholder="Search symbol…"
              />
              {searchOpen && (symbolSearch || searchResults.length > 0) && (
                <div className="absolute z-50 top-full left-0 right-0 mt-0.5 bg-gray-800 border border-gray-700 rounded shadow-lg max-h-48 overflow-y-auto">
                  {symbolSearch && searchResults.length === 0 && (
                    <div className="px-2 py-1.5 text-gray-500 text-xs">No results</div>
                  )}
                  {searchResults.map(r => (
                    <button key={r.symbol} onMouseDown={() => {
                      setSymbol(r.symbol)
                      setSearchOpen(false)
                      setSymbolSearch('')
                      setSearchResults([])
                    }}
                      className="w-full text-left px-2 py-1 text-xs hover:bg-gray-700 flex items-center gap-1.5">
                      <span className="text-white font-medium">{r.symbol}</span>
                      <span className="text-gray-500 text-xs">{r.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div>
            <label className="text-gray-500 block mb-0.5">Quantity</label>
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={e => setQuantity(Math.max(1, +e.target.value))}
              className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-gray-500 block mb-0.5">Interval</label>
            <select
              value={timeframe}
              onChange={e => setTimeframe(e.target.value)}
              className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            >
              {['1m', '5m', '15m', '30m', '1h'].map(i => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-gray-500 block mb-0.5">Validity</label>
            <select
              value={validity}
              onChange={e => setValidity(e.target.value as 'DAY' | 'CNC' | 'auto')}
              className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            >
              <option value="DAY">DAY (MIS)</option>
              <option value="CNC">CNC (Carry)</option>
              <option value="auto">Auto (AI decides)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="text-gray-500 block mb-0.5">Min Confidence: <span className="text-white font-medium">{minConfidence}%</span></label>
          <input
            type="range" min={50} max={90} value={minConfidence}
            onChange={e => setMinConfidence(+e.target.value)}
            className="w-full accent-blue-500"
          />
        </div>
      </div>

      {/* Error banner — start errors */}
      {startError && (
        <div className="flex items-start gap-2 bg-red-900/30 border border-red-700/40 rounded-lg px-2.5 py-2 text-red-300 text-xs">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>{startError}</span>
        </div>
      )}

      {/* Live order error — shown when Angel One rejects the order */}
      {currentSession?.last_error && (
        <div className="flex items-start gap-2 bg-orange-900/30 border border-orange-700/40 rounded-lg px-2.5 py-2 text-orange-300 text-xs">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <div>
            <span className="font-semibold">Live order failed:</span> {currentSession.last_error}
            <div className="text-orange-500 mt-0.5">Order fell back to paper mode.</div>
          </div>
        </div>
      )}

      {/* Start / Stop */}
      <button
        onClick={isRunning ? handleStop : handleStart}
        disabled={loading}
        className={`w-full py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
          isRunning ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-green-600 hover:bg-green-500 text-white'
        } disabled:opacity-50`}
      >
        {isRunning ? <><Square className="w-4 h-4" /> Stop Algo</> : <><Play className="w-4 h-4" /> Start Algo</>}
      </button>

      {/* Status */}
      {currentSession && (
        <div className="bg-gray-800 rounded-lg p-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${currentSession.running ? 'bg-green-900/60 text-green-300' : 'bg-gray-700 text-gray-400'}`}>
              {currentSession.running ? 'Running' : 'Stopped'}
            </span>
            <span className="text-gray-500">mode: <span className="text-white">{currentSession.mode}</span></span>
            <span className="text-gray-600">{currentSession.interval} · {currentSession.validity}</span>
          </div>
          {currentSession.last_signal && (
            <div className="text-gray-400">
              <span className="text-gray-500">Last signal: </span>
              <span className={`font-semibold ${currentSession.last_signal.direction === 'CE' ? 'text-green-400' : 'text-red-400'}`}>
                {currentSession.last_signal.direction}
              </span>
              {' '}{currentSession.last_signal.confidence}%
              <span className="text-gray-600 ml-1">@ {currentSession.last_signal.time}</span>
            </div>
          )}
          {currentSession.last_order && (
            <div className="text-gray-400">
              <span className="text-gray-500">Last order: </span>
              <span className={`font-semibold ${currentSession.last_order.direction === 'CE' ? 'text-green-400' : 'text-red-400'}`}>
                {currentSession.last_order.direction}
              </span>
              {' '}@ ₹{currentSession.last_order.entry}
              <span className="text-gray-600 ml-1">({currentSession.last_order.mode}) {currentSession.last_order.time}</span>
            </div>
          )}
          {currentSession.log.length > 0 && (
            <div className="bg-gray-900 rounded p-1.5 max-h-32 overflow-y-auto">
              {[...currentSession.log].reverse().map((line, i) => (
                <div key={i} className="font-mono text-gray-400 text-xs leading-5">{line}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* All sessions summary — shows all running symbols/modes with individual stop buttons */}
      {sessions.length > 0 && (
        <div className="space-y-1">
          <p className="text-gray-500 text-xs">Running sessions</p>
          {sessions.map(s => (
            <div key={s.session_key} className="flex items-center gap-2 text-xs bg-gray-800 rounded px-2 py-1">
              <span className="font-bold text-white">{s.symbol}</span>
              <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                s.mode === 'live' ? 'bg-orange-900/60 text-orange-300' : 'bg-indigo-900/60 text-indigo-300'
              }`}>
                {s.mode}
              </span>
              <span className={`px-1 py-0.5 rounded text-xs ${s.running ? 'bg-green-900/60 text-green-300' : 'bg-gray-700 text-gray-400'}`}>
                {s.running ? 'ON' : 'OFF'}
              </span>
              <span className="text-gray-600">{s.interval}</span>
              {s.last_signal && (
                <span className={`font-medium ${s.last_signal.direction === 'CE' ? 'text-green-400' : 'text-red-400'}`}>
                  {s.last_signal.direction} {s.last_signal.confidence}%
                </span>
              )}
              {s.running && (
                <button
                  onClick={async () => {
                    await fetch(`${API()}/api/algo/stop/${s.symbol}?mode=${s.mode}`, { method: 'POST' })
                    await fetchStatus()
                  }}
                  className="ml-auto px-2 py-0.5 bg-red-800 hover:bg-red-700 rounded text-xs text-red-200"
                >
                  Stop
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Angel One connection */}
      {mode === 'live' && (
        <div className="bg-gray-800 rounded-lg p-2.5 space-y-2 border border-orange-900/40">
          <div className="flex items-center gap-2">
            {angelConnected
              ? <><Wifi className="w-3.5 h-3.5 text-green-400" /><span className="text-green-400 font-medium">Angel One Connected</span></>
              : <><WifiOff className="w-3.5 h-3.5 text-red-400" /><span className="text-red-400 font-medium">Not Connected</span></>
            }
          </div>
          {hasAngelOneCreds() ? (
            <button
              onClick={handleAngelOneConnect}
              disabled={angelLoading}
              className="w-full py-1.5 bg-orange-700 hover:bg-orange-600 rounded text-xs font-medium disabled:opacity-50"
            >
              {angelLoading ? 'Connecting...' : angelConnected ? 'Reconnect Angel One' : 'Connect Angel One'}
            </button>
          ) : (
            <div className="flex items-center gap-2 text-yellow-400 text-xs bg-yellow-900/20 rounded px-2 py-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>No credentials saved.</span>
              <Link to="/settings" className="underline flex items-center gap-1 hover:text-yellow-200">
                <Settings className="w-3 h-3" /> Go to Settings
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
