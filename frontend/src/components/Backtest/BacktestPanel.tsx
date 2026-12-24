import { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import { Play, Sparkles, ChevronDown, ChevronUp, Search } from 'lucide-react'
import type { BacktestResult } from '../../types'
import BacktestChart from './BacktestChart'
import { getApi } from '../../lib/api'

const API = getApi

const STRATEGIES = [
  { key: 'orb_15min',    name: '15-Min Opening Range Breakout' },
  { key: 'rsi_oversold',   name: 'RSI Oversold/Overbought' },
  { key: 'macd_crossover', name: 'MACD Crossover' },
  { key: 'ema_crossover',  name: 'EMA 20/50 Crossover' },
  { key: 'bb_breakout',    name: 'Bollinger Band Breakout' },
  { key: 'vwap_crossover', name: 'VWAP Crossover' },
  { key: 'ema_9_21',       name: 'EMA 9/21 Crossover' },
  { key: 'rsi_macd',       name: 'RSI + MACD Combined' },
  { key: 'stochastic',     name: 'Stochastic Crossover' },
  { key: 'supertrend',     name: 'Supertrend (ATR)' },
  { key: 'adx_trend',      name: 'ADX Trend Filter' },
]

const IVLS = [
  { v: '1d',  l: 'Daily' },
  { v: '1h',  l: '1 Hour' },
  { v: '30m', l: '30 Min' },
  { v: '15m', l: '15 Min' },
  { v: '5m',  l: '5 Min' },
  { v: '1m',  l: '1 Min' },
]

// Max lookback days per interval per data source
const AO_LIMITS: Record<string, number> = {
  '1m': 30, '3m': 60, '5m': 100, '15m': 200, '30m': 200, '1h': 400, '1d': 3650,
}
const YF_LIMITS: Record<string, number> = {
  '1m': 7, '5m': 60, '15m': 60, '30m': 60, '1h': 730, '1d': 1825,
}

function toDateStr(d: Date) {
  return d.toISOString().split('T')[0]
}
const TODAY = toDateStr(new Date())
const YEAR_AGO = toDateStr(new Date(new Date().setFullYear(new Date().getFullYear() - 1)))
const DAYS60_AGO = toDateStr(new Date(Date.now() - 60 * 24 * 60 * 60 * 1000))

function maxStartDate(interval: string, aoConnected: boolean): string {
  const days = (aoConnected ? AO_LIMITS : YF_LIMITS)[interval] ?? 60
  return toDateStr(new Date(Date.now() - days * 24 * 60 * 60 * 1000))
}

function intervalHint(interval: string, aoConnected: boolean): string {
  const limits = aoConnected ? AO_LIMITS : YF_LIMITS
  const days = limits[interval] ?? 60
  const src = aoConnected ? 'Angel One' : 'Yahoo Finance'
  return `${src} provides up to ${days} days of ${interval} data`
}

const EXAMPLES = [
  'Buy when RSI drops below 35 and price is above VWAP. Sell when RSI goes above 65.',
  'Buy when EMA 9 crosses above EMA 21 and ADX is above 25. Sell when EMA 9 crosses below EMA 21.',
  'Buy when price closes below the lower Bollinger Band and RSI < 40. Sell when price touches the upper Bollinger Band.',
  'Buy when Stochastic %K crosses above %D in oversold zone (below 20). Sell when it crosses below %D in overbought zone (above 80).',
  'Buy when Supertrend turns bullish and MACD is above its signal line. Sell when Supertrend turns bearish.',
]

interface AiInterpretation {
  strategy_name: string
  explanation: string
  buy_conditions: Array<{ left: string; op: string; right: string | number }>
  sell_conditions: Array<{ left: string; op: string; right: string | number }>
}

interface CustomResult extends BacktestResult {
  ai_interpretation?: AiInterpretation
}

function SymbolSearch({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const [query, setQuery] = useState(value)
  const [results, setResults] = useState<Array<{ symbol: string; type: string }>>([])
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    if (!query.trim() || query === value) { setResults([]); return }
    const t = setTimeout(() => {
      axios.get(`${API()}/api/market/search?q=${encodeURIComponent(query.toUpperCase())}`)
        .then(r => { setResults(r.data || []); setOpen(true) })
        .catch(() => setResults([]))
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  const select = (sym: string) => {
    onChange(sym)
    setQuery(sym)
    setResults([])
    setOpen(false)
  }

  const TYPE_COLOR: Record<string, string> = {
    INDEX: 'bg-blue-900 text-blue-200',
    STOCK: 'bg-green-900 text-green-200',
    COMMODITY: 'bg-yellow-900 text-yellow-200',
  }

  return (
    <div ref={ref} className="relative">
      <label className="text-gray-500 text-xs mb-1 block">Symbol</label>
      <div className="relative">
        <Search className="absolute left-2 top-2.5 w-3.5 h-3.5 text-gray-500" />
        <input
          className="w-full bg-gray-800 rounded-lg pl-7 pr-3 py-2 border border-gray-700 text-sm focus:border-blue-500 outline-none"
          value={query}
          onChange={e => setQuery(e.target.value.toUpperCase())}
          onFocus={() => query !== value && results.length > 0 && setOpen(true)}
          placeholder="Search symbol…"
        />
      </div>
      {open && results.length > 0 && (
        <div className="absolute z-20 w-full mt-1 bg-gray-800 border border-gray-700 rounded-lg shadow-xl max-h-48 overflow-y-auto">
          {results.map(r => (
            <button key={r.symbol} onClick={() => select(r.symbol)}
              className="w-full text-left px-3 py-2 hover:bg-gray-700 flex justify-between items-center text-sm">
              <span className="font-medium">{r.symbol}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded ${TYPE_COLOR[r.type] ?? ''}`}>{r.type}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ResultStats({ result }: { result: BacktestResult }) {
  const f = (v: number) => v.toLocaleString('en-IN', { minimumFractionDigits: 2 })
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-base font-bold text-white">{result.symbol} — {result.strategy}</h3>
          <p className="text-xs text-gray-500">{result.start_date} to {result.end_date}</p>
        </div>
        <div className={`text-2xl font-bold ${result.total_pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
          {result.total_pnl >= 0 ? '+' : ''}&#8377;{f(result.total_pnl)}
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        {[
          { l: 'Total Trades',  v: String(result.total_trades),                c: 'text-white' },
          { l: 'Win Rate',      v: result.win_rate + '%',                      c: result.win_rate >= 50 ? 'text-green-400' : 'text-red-400' },
          { l: 'Avg Win',       v: '₹' + f(result.avg_win),                   c: 'text-green-400' },
          { l: 'Avg Loss',      v: '₹' + f(result.avg_loss),                  c: 'text-red-400' },
          { l: 'Max Drawdown',  v: result.max_drawdown + '%',                  c: 'text-red-400' },
          { l: 'Sharpe Ratio',  v: String(result.sharpe_ratio),                c: result.sharpe_ratio >= 1 ? 'text-green-400' : 'text-yellow-400' },
          { l: 'Final Capital', v: '₹' + f(result.final_capital),             c: 'text-white' },
          { l: 'W / L',         v: `${result.winning_trades} / ${result.losing_trades}`, c: 'text-white' },
        ].map(item => (
          <div key={item.l} className="bg-gray-800 rounded-lg p-3">
            <div className="text-xs text-gray-500 mb-1">{item.l}</div>
            <div className={`text-lg font-bold ${item.c}`}>{item.v}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function BuiltinTab({ aoConnected }: { aoConnected: boolean }) {
  const [form, setForm] = useState({
    symbol: 'NIFTY', strategy: 'rsi_oversold',
    start_date: YEAR_AGO, end_date: TODAY,
    interval: '1d', initial_capital: 100000, quantity: 1,
  })
  const [result, setResult] = useState<BacktestResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // ORB always needs 15m data limited to ~60 days
  const isOrb = form.strategy === 'orb_15min'

  function handleStrategyChange(strategy: string) {
    setForm(f => ({
      ...f,
      strategy,
      ...(strategy === 'orb_15min' ? { start_date: DAYS60_AGO, interval: '15m' } : {}),
    }))
  }

  function handleIntervalChange(interval: string) {
    setForm(f => ({ ...f, interval, start_date: maxStartDate(interval, aoConnected) }))
  }

  const run = async () => {
    setLoading(true); setError('')
    try {
      const r = await axios.post(`${API()}/api/backtest/run`, form)
      if (r.data.error) setError(r.data.error); else setResult(r.data)
    } catch (e: any) { setError(e?.response?.data?.detail || 'Backtest failed') }
    finally { setLoading(false) }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
        <SymbolSearch value={form.symbol} onChange={s => setForm(f => ({ ...f, symbol: s }))} />

        {([
          { label: 'Strategy', key: 'strategy', opts: STRATEGIES.map(s => ({ v: s.key, l: s.name })) },
          { label: 'Interval', key: 'interval', opts: IVLS },
        ] as const).map(({ label, key, opts }) => (
          <div key={key}>
            <label className="text-gray-500 text-xs mb-1 block">{label}</label>
            <select className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
              value={(form as any)[key]}
              onChange={e => {
                if (key === 'strategy') handleStrategyChange(e.target.value)
                else handleIntervalChange(e.target.value)
              }}>
              {opts.map((o: any) => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
          </div>
        ))}

        <div className="col-span-2 md:col-span-3">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${aoConnected ? 'bg-blue-400' : 'bg-gray-500'}`} />
            {intervalHint(form.interval, aoConnected)}
          </p>
        </div>

        {isOrb && (
          <div className="col-span-2 md:col-span-3 bg-blue-900/20 border border-blue-700/40 rounded-lg px-3 py-2 text-xs text-blue-300">
            ORB uses 15-min data. Yahoo Finance only stores ~60 days of intraday history, so the date range has been set to last 60 days. For longer history, a broker API (Zerodha/Upstox) is required.
          </div>
        )}
        <div>
          <label className="text-gray-500 text-xs mb-1 block">Start Date</label>
          <input type="date" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
            value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} />
        </div>
        <div>
          <label className="text-gray-500 text-xs mb-1 block">End Date</label>
          <input type="date" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
            value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} />
        </div>
        <div>
          <label className="text-gray-500 text-xs mb-1 block">Capital (₹)</label>
          <input type="number" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
            value={form.initial_capital} onChange={e => setForm(f => ({ ...f, initial_capital: +e.target.value }))} />
        </div>
      </div>
      <button onClick={run} disabled={loading}
        className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-semibold transition-colors">
        <Play className="w-4 h-4" />{loading ? 'Running…' : 'Run Backtest'}
      </button>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      {result && (
        <>
          <ResultStats result={result} />
          {result.candles && result.candles.length > 0 && (
            <BacktestChart candles={result.candles} trades={result.trades} source={result.source} />
          )}
        </>
      )}
    </div>
  )
}

function CustomTab({ aoConnected }: { aoConnected: boolean }) {
  const [desc, setDesc] = useState('')
  const [form, setForm] = useState({
    symbol: 'NIFTY', start_date: YEAR_AGO, end_date: TODAY,
    interval: '1d', initial_capital: 100000, quantity: 1,
  })
  const [result, setResult] = useState<CustomResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showConds, setShowConds] = useState(false)

  function handleIntervalChange(interval: string) {
    setForm(f => ({ ...f, interval, start_date: maxStartDate(interval, aoConnected) }))
  }

  const run = async () => {
    if (!desc.trim()) { setError('Please describe your strategy first.'); return }
    setLoading(true); setError('')
    try {
      const r = await axios.post(`${API()}/api/backtest/custom`, {
        ...form, strategy_description: desc,
      })
      if (r.data.error) setError(r.data.error); else setResult(r.data)
    } catch (e: any) { setError(e?.response?.data?.detail || 'Custom backtest failed') }
    finally { setLoading(false) }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="text-gray-400 text-xs font-semibold uppercase tracking-wide mb-2 block">
          Describe your strategy in plain English
        </label>
        <textarea
          rows={4}
          className="w-full bg-gray-800 rounded-lg p-3 border border-gray-700 focus:border-blue-500 outline-none text-sm text-white placeholder-gray-600 resize-none"
          placeholder="e.g. Buy when RSI drops below 35 and price is above VWAP. Sell when RSI goes above 65 or price falls below EMA 20."
          value={desc}
          onChange={e => setDesc(e.target.value)}
        />
        <div className="mt-2">
          <span className="text-xs text-gray-600">Examples: </span>
          {EXAMPLES.map((ex, i) => (
            <button key={i} onClick={() => setDesc(ex)}
              className="text-xs text-blue-500 hover:text-blue-400 mr-2">
              Example {i + 1}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-600 mt-1">
          Available indicators: RSI, MACD, EMA(9/20/21/50/200), VWAP, Bollinger Bands, ATR, Stochastic (%K/%D), ADX, Supertrend
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
        <SymbolSearch value={form.symbol} onChange={s => setForm(f => ({ ...f, symbol: s }))} />

        {([
          { label: 'Interval', key: 'interval', opts: IVLS },
        ] as const).map(({ label, key, opts }) => (
          <div key={key}>
            <label className="text-gray-500 text-xs mb-1 block">{label}</label>
            <select className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
              value={(form as any)[key]}
              onChange={e => handleIntervalChange(e.target.value)}>
              {opts.map((o: any) => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
          </div>
        ))}

        <div className="col-span-2 md:col-span-3">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${aoConnected ? 'bg-blue-400' : 'bg-gray-500'}`} />
            {intervalHint(form.interval, aoConnected)}
          </p>
        </div>
        <div>
          <label className="text-gray-500 text-xs mb-1 block">Start Date</label>
          <input type="date" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
            value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} />
        </div>
        <div>
          <label className="text-gray-500 text-xs mb-1 block">End Date</label>
          <input type="date" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
            value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} />
        </div>
        <div>
          <label className="text-gray-500 text-xs mb-1 block">Capital (₹)</label>
          <input type="number" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700 text-sm"
            value={form.initial_capital} onChange={e => setForm(f => ({ ...f, initial_capital: +e.target.value }))} />
        </div>
      </div>

      <button onClick={run} disabled={loading}
        className="flex items-center gap-2 px-6 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 rounded-lg text-sm font-semibold transition-colors">
        <Sparkles className="w-4 h-4" />{loading ? 'AI is analysing…' : 'Analyse & Run AI Backtest'}
      </button>
      {loading && (
        <p className="text-xs text-gray-500 animate-pulse">
          AI is interpreting your strategy and running backtest…
        </p>
      )}
      {error && <p className="text-red-400 text-sm">{error}</p>}

      {result && (
        <div className="space-y-4">
          {result.ai_interpretation && (
            <div className="bg-purple-900/30 border border-purple-700/50 rounded-xl p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-purple-300 text-xs font-semibold uppercase tracking-wide">
                  AI Interpreted as: {result.ai_interpretation.strategy_name}
                </span>
                <button onClick={() => setShowConds(v => !v)}
                  className="text-purple-400 hover:text-purple-200 flex items-center gap-1 text-xs">
                  {showConds ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {showConds ? 'Hide' : 'Show'} conditions
                </button>
              </div>
              <p className="text-gray-300 text-sm">{result.ai_interpretation.explanation}</p>
              {showConds && (
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-green-400 font-semibold mb-1">BUY when:</div>
                    {result.ai_interpretation.buy_conditions.map((c, i) => (
                      <div key={i} className="text-gray-300 font-mono bg-gray-800 rounded px-2 py-0.5 mb-1">
                        {c.left} {c.op} {c.right}
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="text-red-400 font-semibold mb-1">SELL when:</div>
                    {result.ai_interpretation.sell_conditions.map((c, i) => (
                      <div key={i} className="text-gray-300 font-mono bg-gray-800 rounded px-2 py-0.5 mb-1">
                        {c.left} {c.op} {c.right}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <ResultStats result={result} />
          {result.candles && result.candles.length > 0 && (
            <BacktestChart candles={result.candles} trades={result.trades} source={result.source} />
          )}
        </div>
      )}
    </div>
  )
}

export default function BacktestPanel() {
  const [tab, setTab] = useState<'builtin' | 'custom'>('builtin')
  const [aoConnected, setAoConnected] = useState(false)

  useEffect(() => {
    axios.get(`${API()}/api/algo/angelone/status`)
      .then(r => setAoConnected(r.data?.connected === true))
      .catch(() => setAoConnected(false))
  }, [])

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex gap-2">
        <button onClick={() => setTab('builtin')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            tab === 'builtin' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
          }`}>
          <Play className="w-3.5 h-3.5" /> Built-in Strategies
        </button>
        <button onClick={() => setTab('custom')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            tab === 'custom' ? 'bg-purple-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
          }`}>
          <Sparkles className="w-3.5 h-3.5" /> Custom AI Strategy
        </button>
      </div>

      <div className="bg-gray-900 rounded-xl p-4 md:p-6">
        {tab === 'builtin' ? <BuiltinTab aoConnected={aoConnected} /> : <CustomTab aoConnected={aoConnected} />}
      </div>
    </div>
  )
}
