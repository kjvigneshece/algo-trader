import { useEffect, useState } from 'react'
import axios from 'axios'
import { useTraderStore } from '../store'
import { useOrders } from '../hooks/useOrders'
import BacktestPanel from '../components/Backtest/BacktestPanel'
import type { Order } from '../types'

import { getApi } from '../lib/api'

const API = getApi

function toDateStr(d: Date) { return d.toISOString().split('T')[0] }

// India FY: April 1 → March 31
function getFY() {
  const now = new Date()
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  return { from: `${y}-04-01`, to: toDateStr(now) }
}

export default function Reports() {
  const { pnlSummary } = useTraderStore()
  const { refresh } = useOrders()
  const fy = getFY()

  const [from, setFrom]     = useState(fy.from)
  const [to, setTo]         = useState(fy.to)
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => { refresh() }, [])

  const fetchOrders = async (f: string, t: string) => {
    setLoading(true)
    try {
      const r = await axios.get(`${API()}/api/trade/orders/range?from_date=${f}&to_date=${t}`)
      setOrders(Array.isArray(r.data) ? r.data : [])
    } catch { setOrders([]) }
    finally { setLoading(false) }
  }

  useEffect(() => { fetchOrders(from, to) }, [])

  const closed   = orders.filter(o => o.status === 'COMPLETE')
  const realized = closed.reduce((s, o) => s + (o.pnl || 0), 0)
  const winners  = closed.filter(o => (o.pnl || 0) > 0)
  const winRate  = closed.length ? Math.round((winners.length / closed.length) * 100) : 0

  const pnl = pnlSummary?.realized_pnl || 0

  return (
    <div className="h-full overflow-y-auto bg-gray-950 p-4 md:p-6">
      <h1 className="text-2xl font-bold text-white mb-5">Reports & Backtest</h1>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        {[
          { l: "Today's PnL",   v: `${pnl>=0?'+':''}₹${pnl.toFixed(2)}`,           c: pnl>=0 ? 'text-green-400' : 'text-red-400' },
          { l: "Period PnL",    v: `${realized>=0?'+':''}₹${realized.toFixed(2)}`,  c: realized>=0 ? 'text-green-400' : 'text-red-400' },
          { l: "Total Trades",  v: String(closed.length),                            c: 'text-white' },
          { l: "Win Rate",      v: `${winRate}%`,                                    c: 'text-white' },
        ].map(item => (
          <div key={item.l} className="bg-gray-900 rounded-xl p-4">
            <div className="text-xs text-gray-500 mb-1">{item.l}</div>
            <div className={`text-2xl font-bold ${item.c}`}>{item.v}</div>
          </div>
        ))}
      </div>

      {/* Date range filter */}
      <div className="bg-gray-900 rounded-xl p-4 mb-5">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">From</label>
            <input
              type="date"
              value={from}
              max={to}
              onChange={e => setFrom(e.target.value)}
              className="bg-gray-800 text-white text-sm px-3 py-1.5 rounded-lg border border-gray-700 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">To</label>
            <input
              type="date"
              value={to}
              min={from}
              max={toDateStr(new Date())}
              onChange={e => setTo(e.target.value)}
              className="bg-gray-800 text-white text-sm px-3 py-1.5 rounded-lg border border-gray-700 focus:border-blue-500 outline-none"
            />
          </div>
          <button
            onClick={() => fetchOrders(from, to)}
            disabled={loading}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {loading ? 'Loading…' : 'Apply'}
          </button>
          <button
            onClick={() => { const f = getFY(); setFrom(f.from); setTo(f.to); fetchOrders(f.from, f.to) }}
            className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded-lg transition-colors"
          >
            FY {fy.from.slice(0,4)}–{String(parseInt(fy.from.slice(0,4))+1).slice(2)}
          </button>
        </div>
      </div>

      {/* Trades table */}
      <div className="bg-gray-900 rounded-xl p-4 mb-6">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
          Trades · {from} → {to}
          {orders.length > 0 && <span className="ml-2 text-gray-600 font-normal normal-case">{orders.length} records</span>}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-gray-500 text-xs border-b border-gray-800">
                {['Symbol','Type','Side','Qty','Entry','Exit','Target','SL','PnL','Status','Date'].map(h => (
                  <th key={h} className="pb-2 pr-4 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map(o => (
                <tr key={o.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="py-2 pr-4 font-medium text-white">{o.symbol}</td>
                  <td className="py-2 pr-4 text-gray-400">{o.instrument_type}</td>
                  <td className={`py-2 pr-4 font-medium ${o.side==='BUY'?'text-green-400':'text-red-400'}`}>{o.side}</td>
                  <td className="py-2 pr-4 text-gray-300">{o.quantity}</td>
                  <td className="py-2 pr-4 text-gray-300">₹{o.entry_price}</td>
                  <td className="py-2 pr-4 text-gray-300">{o.exit_price ? `₹${o.exit_price}` : '—'}</td>
                  <td className="py-2 pr-4 text-green-400">{o.target_price ? `₹${o.target_price}` : '—'}</td>
                  <td className="py-2 pr-4 text-red-400">{o.sl_price ? `₹${o.sl_price}` : '—'}</td>
                  <td className={`py-2 pr-4 font-bold ${(o.pnl||0)>=0?'text-green-400':'text-red-400'}`}>
                    {o.pnl!=null ? `${o.pnl>=0?'+':''}₹${o.pnl.toFixed(2)}` : '—'}
                  </td>
                  <td className="py-2 pr-4">
                    <span className={`px-1.5 py-0.5 rounded text-xs ${
                      o.status==='OPEN'     ? 'bg-blue-900 text-blue-300' :
                      o.status==='COMPLETE' ? 'bg-green-900 text-green-300' :
                                              'bg-gray-700 text-gray-400'
                    }`}>{o.status}</span>
                  </td>
                  <td className="py-2 text-gray-500 text-xs whitespace-nowrap">
                    {o.created_at ? new Date(o.created_at).toLocaleString('en-IN', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders.length === 0 && !loading && (
            <p className="text-center text-gray-600 py-6">No trades in selected range</p>
          )}
          {loading && (
            <p className="text-center text-gray-600 py-6 animate-pulse">Loading trades…</p>
          )}
        </div>
      </div>

      <BacktestPanel />
    </div>
  )
}
