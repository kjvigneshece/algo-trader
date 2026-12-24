import { useState, useEffect } from 'react'
import { Server, Zap, Settings2, Check, Wifi, WifiOff, Eye, EyeOff, AlertCircle, Brain } from 'lucide-react'
import { get, loadFromServer, saveToServer } from '../lib/settings'
import { getApi, setCustomApi } from '../lib/api'

function Field({
  label, value, onChange, placeholder, type = 'text', hint
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  hint?: string
}) {
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <div>
      <label className="text-xs text-gray-400 block mb-1">{label}</label>
      <div className="relative">
        <input
          type={isPassword && !show ? 'password' : 'text'}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 pr-8"
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow(s => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
          >
            {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-gray-600 mt-0.5">{hint}</p>}
    </div>
  )
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-800 bg-gray-800/50">
        <span className="text-gray-400">{icon}</span>
        <span className="text-sm font-semibold text-white">{title}</span>
      </div>
      <div className="p-4 space-y-3">{children}</div>
    </div>
  )
}

function SaveBtn({ onClick, saved }: { onClick: () => void; saved: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors ${saved ? 'bg-green-700 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
    >
      {saved ? <><Check className="w-3.5 h-3.5" /> Saved</> : 'Save'}
    </button>
  )
}

export default function SettingsPage() {
  // Backend
  const [backendUrl, setBackendUrl] = useState('')
  const [backendStatus, setBackendStatus] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle')
  const [backendSaved, setBackendSaved] = useState(false)

  // Angel One
  const [angelApiKey, setAngelApiKey] = useState('')
  const [angelClientId, setAngelClientId] = useState('')
  const [angelPassword, setAngelPassword] = useState('')
  const [angelTotpSecret, setAngelTotpSecret] = useState('')
  const [angelConnected, setAngelConnected] = useState(false)
  const [angelConnecting, setAngelConnecting] = useState(false)
  const [angelError, setAngelError] = useState('')
  const [angelSaved, setAngelSaved] = useState(false)

  // Groq
  const [groqKey, setGroqKey] = useState('')
  const [groqModel, setGroqModel] = useState('')
  const [groqSaved, setGroqSaved] = useState(false)

  // Defaults
  const [defSymbol, setDefSymbol] = useState('')
  const [defQty, setDefQty] = useState('')
  const [defInterval, setDefInterval] = useState('')
  const [defSaved, setDefSaved] = useState(false)

  useEffect(() => {
    const fill = () => {
      setBackendUrl(get('BACKEND_URL'))
      setAngelApiKey(get('ANGEL_API_KEY'))
      setAngelClientId(get('ANGEL_CLIENT_ID'))
      setAngelPassword(get('ANGEL_PASSWORD'))
      setAngelTotpSecret(get('ANGEL_TOTP_SECRET'))
      setGroqKey(get('GROQ_API_KEY'))
      setGroqModel(get('GROQ_MODEL') || 'openai/gpt-oss-120b')
      setDefSymbol(get('DEFAULT_SYMBOL') || 'NIFTY')
      setDefQty(get('DEFAULT_QTY') || '1')
      setDefInterval(get('DEFAULT_INTERVAL') || '5m')
    }
    fill()
    fetchAngelStatus()
    loadFromServer().then(fill)
  }, [])

  async function fetchAngelStatus() {
    try {
      const r = await fetch(`${getApi()}/api/algo/angelone/status`)
      const d = await r.json()
      setAngelConnected(d.connected ?? false)
    } catch { /* ignore */ }
  }

  async function testBackend() {
    if (!backendUrl.trim()) return
    setBackendStatus('checking')
    try {
      const ctrl = new AbortController()
      setTimeout(() => ctrl.abort(), 3000)
      await fetch(`${backendUrl.trim().replace(/\/$/, '')}/health`, { signal: ctrl.signal })
      setBackendStatus('ok')
    } catch {
      setBackendStatus('fail')
    }
  }

  function saveBackend() {
    setCustomApi(backendUrl)
    if (backendUrl.trim()) localStorage.setItem('algo_custom_api_url', backendUrl.trim())
    else localStorage.removeItem('algo_custom_api_url')
    setBackendSaved(true)
    setTimeout(() => setBackendSaved(false), 2000)
  }

  async function saveAngel() {
    await saveToServer({
      ANGEL_API_KEY: angelApiKey,
      ANGEL_CLIENT_ID: angelClientId,
      ANGEL_PASSWORD: angelPassword,
      ANGEL_TOTP_SECRET: angelTotpSecret,
    })
    setAngelSaved(true)
    setTimeout(() => setAngelSaved(false), 2000)
  }

  async function connectAngel() {
    if (!angelApiKey || !angelClientId || !angelPassword || !angelTotpSecret) {
      setAngelError('Fill all fields before connecting.')
      return
    }
    await saveAngel()
    setAngelConnecting(true)
    setAngelError('')
    try {
      const r = await fetch(`${getApi()}/api/algo/angelone/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: angelApiKey,
          client_id: angelClientId,
          password: angelPassword,
          totp_secret: angelTotpSecret,
        }),
      })
      const d = await r.json()
      if (d.success) {
        setAngelConnected(true)
        setAngelError('')
      } else {
        setAngelConnected(false)
        setAngelError(d.error || 'Connection failed')
      }
    } catch (e: unknown) {
      setAngelError(e instanceof Error ? e.message : 'Network error')
    } finally {
      setAngelConnecting(false)
    }
  }

  async function disconnectAngel() {
    await fetch(`${getApi()}/api/algo/angelone/disconnect`, { method: 'POST' })
    setAngelConnected(false)
  }

  function saveGroq() {
    saveToServer({ GROQ_API_KEY: groqKey, GROQ_MODEL: groqModel })
    setGroqSaved(true)
    setTimeout(() => setGroqSaved(false), 2000)
  }

  function saveDefaults() {
    saveToServer({ DEFAULT_SYMBOL: defSymbol, DEFAULT_QTY: defQty, DEFAULT_INTERVAL: defInterval })
    setDefSaved(true)
    setTimeout(() => setDefSaved(false), 2000)
  }

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4 overflow-y-auto h-full">
      <div className="flex items-center gap-2 pb-1">
        <Settings2 className="w-5 h-5 text-gray-400" />
        <h1 className="text-base font-bold text-white">Configuration</h1>
        <span className="text-xs text-gray-500 ml-1">Saved to server — available on any device</span>
      </div>

      {/* ── Backend Server ─────────────────────────────────── */}
      <Section icon={<Server className="w-4 h-4" />} title="Backend Server">
        <p className="text-xs text-gray-500">
          By default the app uses the Render cloud backend. When running the backend on your laptop,
          paste the Cloudflare tunnel URL here so live trading uses your local machine.
        </p>
        <Field
          label="Custom Backend URL (Cloudflare tunnel / local)"
          value={backendUrl}
          onChange={v => { setBackendUrl(v); setBackendStatus('idle') }}
          placeholder="https://abc-123.trycloudflare.com"
        />
        <p className="text-xs text-gray-600">
          Run on laptop: <code className="text-gray-500 bg-gray-800 px-1 rounded">cloudflared tunnel --url http://localhost:8000</code>
        </p>
        {backendStatus === 'ok'       && <p className="text-xs text-green-400 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Reachable</p>}
        {backendStatus === 'fail'     && <p className="text-xs text-red-400">Could not reach that URL</p>}
        {backendStatus === 'checking' && <p className="text-xs text-yellow-400">Testing…</p>}
        <div className="flex gap-2">
          <button onClick={testBackend} disabled={!backendUrl.trim()} className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs font-medium disabled:opacity-40">Test</button>
          <SaveBtn onClick={saveBackend} saved={backendSaved} />
          {backendUrl && (
            <button onClick={() => { setBackendUrl(''); saveBackend() }} className="px-3 py-1.5 bg-red-900/40 hover:bg-red-900/70 text-red-400 rounded-lg text-xs">
              Use Render
            </button>
          )}
        </div>
      </Section>

      {/* ── Angel One ──────────────────────────────────────── */}
      <Section icon={<Zap className="w-4 h-4 text-orange-400" />} title="Angel One — SmartAPI">
        <div className="flex items-center gap-2">
          {angelConnected
            ? <><Wifi className="w-3.5 h-3.5 text-green-400" /><span className="text-green-400 text-xs font-medium">Connected</span></>
            : <><WifiOff className="w-3.5 h-3.5 text-gray-500" /><span className="text-gray-500 text-xs">Not connected</span></>
          }
        </div>
        <Field label="API Key" value={angelApiKey} onChange={setAngelApiKey} placeholder="From smartapi.angelbroking.com" />
        <Field label="Client ID" value={angelClientId} onChange={setAngelClientId} placeholder="Your Angel One login ID (e.g. A123456)" />
        <Field label="MPIN" value={angelPassword} onChange={setAngelPassword} placeholder="4-digit trading PIN" type="password" />
        <Field
          label="TOTP Secret"
          value={angelTotpSecret}
          onChange={setAngelTotpSecret}
          placeholder="Base32 key shown during TOTP setup"
          type="password"
          hint="Angel One app → Profile → Security → TOTP Setup — save the Base32 key shown."
        />
        {angelError && (
          <div className="flex items-start gap-1.5 text-red-400 text-xs">
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{angelError}
          </div>
        )}
        <div className="flex gap-2">
          <button
            onClick={connectAngel}
            disabled={angelConnecting}
            className="flex-1 py-1.5 bg-orange-700 hover:bg-orange-600 rounded-lg text-xs font-medium disabled:opacity-50"
          >
            {angelConnecting ? 'Connecting…' : angelConnected ? 'Reconnect' : 'Save & Connect'}
          </button>
          {angelConnected && (
            <button onClick={disconnectAngel} className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs text-gray-400">
              Disconnect
            </button>
          )}
        </div>
        {angelSaved && <p className="text-xs text-green-400 flex items-center gap-1"><Check className="w-3 h-3" /> Credentials saved</p>}
      </Section>

      {/* ── Groq AI ────────────────────────────────────────── */}
      <Section icon={<Brain className="w-4 h-4 text-purple-400" />} title="Groq AI — Market Analysis">
        <p className="text-xs text-gray-500">
          Used for AI-powered trade signals. Get a free key at console.groq.com.
        </p>
        <Field
          label="Groq API Key"
          value={groqKey}
          onChange={setGroqKey}
          placeholder="gsk_..."
          type="password"
          hint="Free tier is enough. Stored on server, not in git."
        />
        <div>
          <label className="text-xs text-gray-400 block mb-1">Model</label>
          <select
            value={groqModel}
            onChange={e => setGroqModel(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            <option value="openai/gpt-oss-120b">openai/gpt-oss-120b (default — accurate)</option>
            <option value="qwen/qwen3.8-27b">qwen/qwen3.8-27b (fast)</option>
            <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option>
            <option value="llama-3.1-8b-instant">llama-3.1-8b-instant (fastest)</option>
            <option value="compound-beta">compound-beta (Groq compound)</option>
          </select>
        </div>
        <SaveBtn onClick={saveGroq} saved={groqSaved} />
      </Section>

      {/* ── Defaults ───────────────────────────────────────── */}
      <Section icon={<Settings2 className="w-4 h-4 text-gray-400" />} title="Algo Defaults">
        <p className="text-xs text-gray-500">Pre-fill values when you open the Algo panel.</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Symbol" value={defSymbol} onChange={setDefSymbol} placeholder="NIFTY" />
          <Field label="Quantity" value={defQty} onChange={setDefQty} placeholder="1" />
          <div>
            <label className="text-xs text-gray-400 block mb-1">Interval</label>
            <select value={defInterval} onChange={e => setDefInterval(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500">
              {['1m','5m','15m','30m','1h'].map(i => <option key={i}>{i}</option>)}
            </select>
          </div>
        </div>
        <SaveBtn onClick={saveDefaults} saved={defSaved} />
      </Section>
    </div>
  )
}
