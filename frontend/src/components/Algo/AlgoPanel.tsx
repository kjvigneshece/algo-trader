import { useState, useEffect, useRef } from 'react'
import { Play, Square, Wifi, WifiOff, ExternalLink, Bot, AlertCircle } from 'lucide-react'
import type { AlgoConfig, AlgoStatus } from '../../types'

import { getApi } from '../../lib/api'

const API = getApi

export default function AlgoPanel() {
  const [mode, setMode] = useState<'paper' | 'live'>('paper')
  const [broker, setBroker] = useState<'angel_one' | 'zerodha'>('angel_one')
  const [symbol, setSymbol] = useState('NIFTY')
  const [quantity, setQuantity] = useState(1)
  const [minConfidence, setMinConfidence] = useState(65)
  const [timeframe, setTimeframe] = useState('5m')
  const [validity, setValidity] = useState<'DAY' | 'CNC' | 'auto'>('DAY')
  const [sessions, setSessions] = useState<AlgoStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  // Angel One state
  const [angelApiKey, setAngelApiKey] = useState('')
  const [angelClientId, setAngelClientId] = useState('')
  const [angelPassword, setAngelPassword] = useState('')
  const [angelTotpSecret, setAngelTotpSecret] = useState('')
  const [angelConnected, setAngelConnected] = useState(false)
  const [angelLoading, setAngelLoading] = useState(false)

  // Zerodha state
  const [apiKey, setApiKey] = useState('')
  const [apiSecret, setApiSecret] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [zerodhaSymbol, setZerodhaSymbol] = useState('')
  const [zerodhaConnected, setZerodhaConnected] = useState(false)
  const [zerodhaLoading, setZerodhaLoading] = useState(false)

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const currentSession = sessions.find(s => s.symbol === symbol.toUpperCase())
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

  async function fetchZerodhaStatus() {
    try {
      const r = await fetch(`${API()}/api/algo/zerodha/status`)
      const data = await r.json()
      setZerodhaConnected(data.connected ?? false)
    } catch { /* ignore */ }
  }

  useEffect(() => {
    fetchStatus()
    fetchAngelStatus()
    fetchZerodhaStatus()
  }, [])

  useEffect(() => {
    if (pollRef.current) clearInterval(pollRef.current)
    if (isRunning) {
      pollRef.current = setInterval(fetchStatus, 10_000)
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [isRunning])

  async function handleStart() {
    setLoading(true)
    setStartError(null)
    try {
      const config: AlgoConfig = {
        symbol: symbol.toUpperCase(),
        mode,
        broker: mode === 'live' ? broker : 'paper',
        interval: timeframe,
        quantity,
        min_confidence: minConfidence,
        validity,
        zerodha_symbol: mode === 'live' && broker === 'zerodha' ? zerodhaSymbol || undefined : undefined,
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
      pollRef.current = setInterval(fetchStatus, 10_000)
    } finally {
      setLoading(false)
    }
  }

  async function handleStop() {
    setLoading(true)
    try {
      await fetch(`${API()}/api/algo/stop/${symbol.toUpperCase()}`, { method: 'POST' })
      await fetchStatus()
      if (pollRef.current) clearInterval(pollRef.current)
    } finally {
      setLoading(false)
    }
  }

  async function handleAngelOneConnect() {
    setAngelLoading(true)
    try {
      const r = await fetch(`${API()}/api/algo/angelone/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: angelApiKey,
          client_id: angelClientId,
          password: angelPassword,
          totp_secret: angelTotpSecret,
        }),
      })
      const data = await r.json()
      setAngelConnected(data.success ?? false)
      if (!data.success && data.error) setStartError(data.error)
    } finally {
      setAngelLoading(false)
    }
  }

  async function handleZerodhaConnect() {
    setZerodhaLoading(true)
    try {
      const r = await fetch(`${API()}/api/algo/zerodha/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey, api_secret: apiSecret, access_token: accessToken || undefined }),
      })
      const data = await r.json()
      setZerodhaConnected(data.connected ?? false)
    } finally {
      setZerodhaLoading(false)
    }
  }

  async function handleZerodhaLoginUrl() {
    const r = await fetch(`${API()}/api/algo/zerodha/login-url`)
    const data = await r.json()
    if (data.login_url) window.open(data.login_url, '_blank')
  }

  return (
    <div className="p-3 space-y-3 text-xs">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Bot className="w-4 h-4 text-purple-400" />
        <span className="text-sm font-semibold text-white">Algo Trading</span>
        <span className="ml-auto text-gray-500 text-xs">AI-driven auto orders</span>
      </div>

      {/* Broker tabs: Paper / Angel One / Zerodha */}
      <div className="flex gap-1 bg-gray-800 rounded-lg p-1">
        <button
          onClick={() => setMode('paper')}
          className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${mode === 'paper' ? 'bg-gray-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
        >
          Paper
        </button>
        <button
          onClick={() => { setMode('live'); setBroker('angel_one') }}
          className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${mode === 'live' && broker === 'angel_one' ? 'bg-orange-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
        >
          Angel One
        </button>
        <button
          onClick={() => { setMode('live'); setBroker('zerodha') }}
          className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${mode === 'live' && broker === 'zerodha' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
        >
          Zerodha
        </button>
      </div>

      {/* Angel One not connected notice */}
      {mode === 'live' && broker === 'angel_one' && !angelConnected && (
        <div className="flex items-start gap-2 bg-yellow-900/30 border border-yellow-700/40 rounded-lg px-2.5 py-2 text-yellow-300 text-xs">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>Connect Angel One below to enable live order execution. Orders run as paper until connected.</span>
        </div>
      )}

      {/* Zerodha coming soon notice */}
      {mode === 'live' && broker === 'zerodha' && (
        <div className="flex items-start gap-2 bg-yellow-900/30 border border-yellow-700/40 rounded-lg px-2.5 py-2 text-yellow-300 text-xs">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>Zerodha live execution coming soon. Configure credentials below. Orders run as paper until enabled.</span>
        </div>
      )}

      {/* Settings */}
      <div className="bg-gray-800 rounded-lg p-2.5 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-gray-500 block mb-0.5">Symbol</label>
            <input
              type="text"
              value={symbol}
              onChange={e => setSymbol(e.target.value.toUpperCase())}
              className="w-full bg-gray-700 rounded px-2 py-1 text-white uppercase"
              placeholder="NIFTY"
            />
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
            type="range"
            min={50}
            max={90}
            value={minConfidence}
            onChange={e => setMinConfidence(+e.target.value)}
            className="w-full accent-blue-500"
          />
        </div>

        {mode === 'live' && broker === 'zerodha' && (
          <div>
            <label className="text-gray-500 block mb-0.5">Zerodha Tradingsymbol (optional)</label>
            <input
              type="text"
              value={zerodhaSymbol}
              onChange={e => setZerodhaSymbol(e.target.value)}
              className="w-full bg-gray-700 rounded px-2 py-1 text-white"
              placeholder="NIFTY24DEC23000CE"
            />
          </div>
        )}
      </div>

      {/* Error banner */}
      {startError && (
        <div className="flex items-start gap-2 bg-red-900/30 border border-red-700/40 rounded-lg px-2.5 py-2 text-red-300 text-xs">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>{startError}</span>
        </div>
      )}

      {/* Start / Stop */}
      <button
        onClick={isRunning ? handleStop : handleStart}
        disabled={loading}
        className={`w-full py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
          isRunning
            ? 'bg-red-600 hover:bg-red-500 text-white'
            : 'bg-green-600 hover:bg-green-500 text-white'
        } disabled:opacity-50`}
      >
        {isRunning
          ? <><Square className="w-4 h-4" /> Stop Algo</>
          : <><Play className="w-4 h-4" /> Start Algo</>
        }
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

      {/* All sessions summary */}
      {sessions.length > 1 && (
        <div className="space-y-1">
          <p className="text-gray-500 text-xs">All sessions</p>
          {sessions.map(s => (
            <div key={s.symbol} className="flex items-center gap-2 text-xs bg-gray-800 rounded px-2 py-1">
              <span className="font-bold text-white">{s.symbol}</span>
              <span className={`px-1.5 py-0.5 rounded text-xs ${s.running ? 'bg-green-900/60 text-green-300' : 'bg-gray-700 text-gray-400'}`}>
                {s.running ? 'ON' : 'OFF'}
              </span>
              <span className="text-gray-500">{s.mode} {s.interval}</span>
              {s.last_signal && (
                <span className={`ml-auto font-medium ${s.last_signal.direction === 'CE' ? 'text-green-400' : 'text-red-400'}`}>
                  {s.last_signal.direction} {s.last_signal.confidence}%
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Angel One credential form */}
      {mode === 'live' && broker === 'angel_one' && (
        <div className="bg-gray-800 rounded-lg p-2.5 space-y-2 border border-orange-900/40">
          <div className="flex items-center gap-2">
            {angelConnected
              ? <><Wifi className="w-3.5 h-3.5 text-green-400" /><span className="text-green-400 font-medium">Angel One Connected</span></>
              : <><WifiOff className="w-3.5 h-3.5 text-red-400" /><span className="text-red-400 font-medium">Not Connected</span></>
            }
          </div>
          <input
            type="text"
            value={angelApiKey}
            onChange={e => setAngelApiKey(e.target.value)}
            className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            placeholder="API Key"
          />
          <input
            type="text"
            value={angelClientId}
            onChange={e => setAngelClientId(e.target.value)}
            className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            placeholder="Client ID (login ID)"
          />
          <input
            type="password"
            value={angelPassword}
            onChange={e => setAngelPassword(e.target.value)}
            className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            placeholder="MPIN / Password"
          />
          <input
            type="password"
            value={angelTotpSecret}
            onChange={e => setAngelTotpSecret(e.target.value)}
            className="w-full bg-gray-700 rounded px-2 py-1 text-white font-mono"
            placeholder="TOTP Secret (base32)"
          />
          <p className="text-gray-500 text-xs">
            Get API key at smartapi.angelbroking.com. TOTP secret is the base32 key shown when setting up your authenticator app.
          </p>
          <button
            onClick={handleAngelOneConnect}
            disabled={angelLoading || !angelApiKey || !angelClientId}
            className="w-full py-1.5 bg-orange-700 hover:bg-orange-600 rounded text-xs font-medium disabled:opacity-50"
          >
            {angelLoading ? 'Connecting...' : 'Connect Angel One'}
          </button>
        </div>
      )}

      {/* Zerodha credential form */}
      {mode === 'live' && broker === 'zerodha' && (
        <div className="bg-gray-800 rounded-lg p-2.5 space-y-2 border border-blue-900/40">
          <div className="flex items-center gap-2">
            {zerodhaConnected
              ? <><Wifi className="w-3.5 h-3.5 text-green-400" /><span className="text-green-400 font-medium">Zerodha Connected</span></>
              : <><WifiOff className="w-3.5 h-3.5 text-red-400" /><span className="text-red-400 font-medium">Not Connected</span></>
            }
          </div>
          <input
            type="text"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            placeholder="API Key"
          />
          <input
            type="password"
            value={apiSecret}
            onChange={e => setApiSecret(e.target.value)}
            className="w-full bg-gray-700 rounded px-2 py-1 text-white"
            placeholder="API Secret"
          />
          <input
            type="text"
            value={accessToken}
            onChange={e => setAccessToken(e.target.value)}
            className="w-full bg-gray-700 rounded px-2 py-1 text-white font-mono"
            placeholder="Access Token (paste here)"
          />
          <div className="flex gap-2">
            <button
              onClick={handleZerodhaConnect}
              disabled={zerodhaLoading || !apiKey}
              className="flex-1 py-1.5 bg-blue-700 hover:bg-blue-600 rounded text-xs font-medium disabled:opacity-50"
            >
              {zerodhaLoading ? 'Connecting...' : 'Save & Connect'}
            </button>
            <button
              onClick={handleZerodhaLoginUrl}
              className="flex items-center gap-1 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-xs text-blue-400"
            >
              <ExternalLink className="w-3 h-3" /> Login URL
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
