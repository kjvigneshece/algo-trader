import { useState } from 'react'
import axios from 'axios'
import { Play } from 'lucide-react'
import type { BacktestResult } from '../../types'

const API = import.meta.env.VITE_API_URL || ''
const STRATEGIES = [
  { key: 'rsi_oversold', name: 'RSI Oversold/Overbought' },
  { key: 'macd_crossover', name: 'MACD Crossover' },
  { key: 'ema_crossover', name: 'EMA 20/50 Crossover' },
  { key: 'bb_breakout', name: 'Bollinger Band Breakout' },
]
const SYMS = ['NIFTY','BANKNIFTY','FINNIFTY','RELIANCE','TCS','INFY','HDFCBANK','SBIN','GOLD','CRUDEOIL']
const IVLS = [{ v: '1d', l: 'Daily' }, { v: '1h', l: '1 Hour' }, { v: '30m', l: '30 Min' }, { v: '15m', l: '15 Min' }]

export default function BacktestPanel() {
  const [form, setForm] = useState({ symbol: 'NIFTY', strategy: 'rsi_oversold', start_date: '2024-01-01', end_date: '2024-12-31', interval: '1d', initial_capital: 100000, quantity: 1 })
  const [result, setResult] = useState<BacktestResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setLoading(true); setError('')
    try {
      const r = await axios.post(`${API}/api/backtest/run`, form)
      if (r.data.error) setError(r.data.error); else setResult(r.data)
    } catch (e: any) { setError(e?.response?.data?.detail || 'Backtest failed') }
    finally { setLoading(false) }
  }
  const f = (v: number) => v.toLocaleString('en-IN', { minimumFractionDigits: 2 })
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-gray-900 rounded-xl p-6">
        <h2 className="text-lg font-bold mb-4">Backtest Strategy</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
          {[
            { label: 'Symbol', key: 'symbol', opts: SYMS.map(s => ({ v: s, l: s })) },
            { label: 'Strategy', key: 'strategy', opts: STRATEGIES.map(s => ({ v: s.key, l: s.name })) },
            { label: 'Interval', key: 'interval', opts: IVLS.map(i => ({ v: i.v, l: i.l })) },
          ].map(({ label, key, opts }) => (
            <div key={key}>
              <label className="text-gray-500 text-xs mb-1 block">{label}</label>
              <select className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700"
                value={(form as any)[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}>
                {opts.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
              </select>
            </div>
          ))}
          <div><label className="text-gray-500 text-xs mb-1 block">Start Date</label>
            <input type="date" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700" value={form.start_date} onChange={e => setForm(f => ({...f, start_date: e.target.value}))} /></div>
          <div><label className="text-gray-500 text-xs mb-1 block">End Date</label>
            <input type="date" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700" value={form.end_date} onChange={e => setForm(f => ({...f, end_date: e.target.value}))} /></div>
          <div><label className="text-gray-500 text-xs mb-1 block">Capital (&#8377;)</label>
            <input type="number" className="w-full bg-gray-800 rounded-lg p-2 border border-gray-700" value={form.initial_capital} onChange={e => setForm(f => ({...f, initial_capital: +e.target.value}))} /></div>
        </div>
        <button onClick={run} disabled={loading}
          className="mt-4 flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-semibold transition-colors">
          <Play className="w-4 h-4" />{loading ? 'Running...' : 'Run Backtest'}
        </button>
        {error && <p className="mt-2 text-red-400 text-sm">{error}</p>}
      </div>
      {result && (
        <div className="bg-gray-900 rounded-xl p-6 space-y-4">
          <div className="flex justify-between items-start">
            <div><h3 className="text-lg font-bold">{result.symbol} — {result.strategy}</h3><p className="text-xs text-gray-500">{result.start_date} to {result.end_date}</p></div>
            <div className={`text-2xl font-bold ${result.total_pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>{result.total_pnl >= 0 ? '+' : ''}&#8377;{f(result.total_pnl)}</div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            {[
              { l: 'Total Trades', v: result.total_trades, c: 'text-white' },
              { l: 'Win Rate', v: result.win_rate + '%', c: result.win_rate >= 50 ? 'text-green-400' : 'text-red-400' },
              { l: 'Avg Win', v: '&#8377;' + f(result.avg_win), c: 'text-green-400' },
              { l: 'Avg Loss', v: '&#8377;' + f(result.avg_loss), c: 'text-red-400' },
              { l: 'Max Drawdown', v: result.max_drawdown + '%', c: 'text-red-400' },
              { l: 'Sharpe Ratio', v: result.sharpe_ratio, c: result.sharpe_ratio >= 1 ? 'text-green-400' : 'text-yellow-400' },
              { l: 'Final Capital', v: '&#8377;' + f(result.final_capital), c: 'text-white' },
              { l: 'W / L', v: `${result.winning_trades} / ${result.losing_trades}`, c: 'text-white' },
            ].map(item => (
              <div key={item.l} className="bg-gray-800 rounded-lg p-3">
                <div className="text-xs text-gray-500 mb-1">{item.l}</div>
                <div className={`text-lg font-bold ${item.c}`} dangerouslySetInnerHTML={{ __html: String(item.v) }} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
