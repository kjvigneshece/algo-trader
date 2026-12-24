import { useState } from 'react'
import { TrendingUp, TrendingDown, Minus, RefreshCw } from 'lucide-react'
import { useTraderStore } from '../../store'
import axios from 'axios'

import { getApi } from '../../lib/api'

const API = getApi

interface Props { onTrade: (dir: 'CE' | 'PE', entry: number, target: number, sl: number) => void }

function ConfBar({ value }: { value: number }) {
  const color = value >= 70 ? 'bg-green-500' : value >= 50 ? 'bg-yellow-500' : 'bg-red-500'
  return <div className="w-full bg-gray-700 rounded-full h-2"><div className={`${color} h-2 rounded-full`} style={{ width: `${value}%` }} /></div>
}

export default function AIPanel({ onTrade }: Props) {
  const { analysis, selectedSymbol, selectedInterval, setAnalysis } = useTraderStore()
  const [loading, setLoading] = useState(false)

  const refresh = async () => {
    if (!selectedSymbol) return
    setLoading(true)
    try {
      const r = await axios.get(`${API()}/api/analysis/${selectedSymbol}?interval=${selectedInterval}`)
      setAnalysis(r.data)
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  if (!analysis) return (
    <div className="bg-gray-900 rounded-xl p-4 flex flex-col items-center justify-center h-full gap-3">
      {loading
        ? <p className="text-gray-500 text-sm animate-pulse">Analysing…</p>
        : <p className="text-gray-500 text-sm">Select an instrument to see analysis</p>
      }
    </div>
  )

  const { suggestion: s, patterns, indicators, trend_bias } = analysis
  const TrendIcon = s.trend === 'BULLISH' ? TrendingUp : s.trend === 'BEARISH' ? TrendingDown : Minus
  const trendColor = s.trend === 'BULLISH' ? 'text-green-400' : s.trend === 'BEARISH' ? 'text-red-400' : 'text-gray-400'
  const dirColor = s.direction === 'CE' ? 'bg-green-600 hover:bg-green-500' : 'bg-red-600 hover:bg-red-500'

  return (
    <div className="bg-gray-900 rounded-xl p-4 h-full overflow-y-auto space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide">AI Analysis</h2>
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${s.source === 'groq' ? 'bg-green-900/50 text-green-400' : 'bg-gray-800 text-gray-500'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${s.source === 'groq' ? 'bg-green-400' : 'bg-gray-500'}`} />
            {s.source === 'groq' ? `Groq AI${s.model ? ` · ${s.model.split('-').slice(0,2).join('-')}` : ''}` : 'Local'}
          </span>
          <button onClick={refresh} className="p-1 text-gray-500 hover:text-gray-300 rounded hover:bg-gray-800" title="Refresh">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <span className={`text-2xl font-bold ${s.direction === 'CE' ? 'text-green-400' : 'text-red-400'}`}>BUY {s.direction}</span>
          <div className={`flex items-center gap-1 ${trendColor}`}><TrendIcon className="w-4 h-4" /><span className="text-sm font-medium">{s.trend}</span></div>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-400 mb-1">
          <span>Confidence: {s.confidence}%</span><span>R:R = 1:{s.risk_reward}</span>
        </div>
        <ConfBar value={s.confidence} />
      </div>

      {/* Higher-timeframe bias banner */}
      {trend_bias && (
        <div className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border ${
          trend_bias.aligned
            ? 'bg-green-900/20 border-green-800/40 text-green-400'
            : 'bg-orange-900/20 border-orange-800/40 text-orange-400'
        }`}>
          <span>
            <span className="text-gray-500 mr-1">{trend_bias.interval.toUpperCase()} Trend:</span>
            <span className="font-semibold">{trend_bias.direction}</span>
            {trend_bias.rsi != null && <span className="text-gray-500 ml-1">(RSI {trend_bias.rsi.toFixed(0)})</span>}
          </span>
          <span>{trend_bias.aligned ? '✓ Aligned' : '⚠ Counter-trend'}</span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="bg-gray-800 rounded-lg p-2"><div className="text-gray-400 text-xs mb-1">Entry</div><div className="font-bold text-white">&#8377;{s.entry.toLocaleString('en-IN')}</div></div>
        <div className="bg-green-900/40 rounded-lg p-2"><div className="text-green-400 text-xs mb-1">Target</div><div className="font-bold text-green-300">&#8377;{s.target.toLocaleString('en-IN')}</div></div>
        <div className="bg-red-900/40 rounded-lg p-2"><div className="text-red-400 text-xs mb-1">Stop Loss</div><div className="font-bold text-red-300">&#8377;{s.stop_loss.toLocaleString('en-IN')}</div></div>
      </div>

      <div className="flex gap-2 text-xs">
        <div className="flex-1 bg-gray-800 rounded p-2"><span className="text-gray-500">Support: </span><span className="text-green-400">&#8377;{s.key_levels.support.toLocaleString('en-IN')}</span></div>
        <div className="flex-1 bg-gray-800 rounded p-2"><span className="text-gray-500">Resistance: </span><span className="text-red-400">&#8377;{s.key_levels.resistance.toLocaleString('en-IN')}</span></div>
      </div>

      {s.reasoning && (
        <div className="bg-gray-800/50 rounded-lg p-3 text-xs text-gray-300 leading-relaxed">
          {s.reasoning}
        </div>
      )}

      {s.lenses ? (
        <div>
          <div className="text-xs text-gray-500 mb-2 uppercase tracking-wide">7-Lens Analysis</div>
          <div className="space-y-1.5">
            {([
              { key: 'edge',        label: 'Edge',        color: 'text-yellow-400' },
              { key: 'regime',      label: 'Regime',      color: 'text-blue-400' },
              { key: 'session',     label: 'Session',     color: 'text-purple-400' },
              { key: 'traps',       label: 'Traps',       color: 'text-red-400' },
              { key: 'entry',       label: 'Entry',       color: 'text-green-400' },
              { key: 'correlation', label: 'Correlation', color: 'text-cyan-400' },
              { key: 'signal',      label: 'Signal',      color: 'text-white font-semibold' },
            ] as { key: keyof typeof s.lenses; label: string; color: string }[]).map(({ key, label, color }) =>
              s.lenses![key] ? (
                <div key={key} className="bg-gray-800 rounded px-2.5 py-1.5 flex gap-2 text-xs">
                  <span className={`shrink-0 w-20 ${color}`}>{label}</span>
                  <span className="text-gray-300 leading-snug">{s.lenses![key]}</span>
                </div>
              ) : null
            )}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 text-xs">
        {indicators?.rsi !== null && (
          <div className="bg-gray-800 rounded p-2 flex justify-between">
            <span className="text-gray-500">RSI</span>
            <span className={indicators.rsi_overbought ? 'text-red-400' : indicators.rsi_oversold ? 'text-green-400' : 'text-white'}>{indicators.rsi?.toFixed(1)}</span>
          </div>
        )}
        {indicators?.macd !== null && (
          <div className="bg-gray-800 rounded p-2 flex justify-between">
            <span className="text-gray-500">MACD</span>
            <span className={(indicators.macd || 0) > 0 ? 'text-green-400' : 'text-red-400'}>{indicators.macd?.toFixed(2)}</span>
          </div>
        )}
      </div>

      {patterns.length > 0 && (
        <div>
          <div className="text-xs text-gray-500 mb-2 uppercase tracking-wide">Detected Patterns</div>
          <div className="flex flex-wrap gap-1">
            {patterns.map((p, i) => (
              <span key={i} className={`text-xs px-2 py-1 rounded-full ${p.type==='bullish'?'bg-green-900/60 text-green-300':p.type==='bearish'?'bg-red-900/60 text-red-300':'bg-gray-700 text-gray-300'}`}>{p.name}</span>
            ))}
          </div>
        </div>
      )}

      <button onClick={() => onTrade(s.direction, s.entry, s.target, s.stop_loss)}
        className={`w-full py-2.5 rounded-lg text-sm font-semibold text-white transition-colors ${dirColor}`}>
        Paper Trade: BUY {s.direction} @ &#8377;{s.entry.toLocaleString('en-IN')}
      </button>
    </div>
  )
}
