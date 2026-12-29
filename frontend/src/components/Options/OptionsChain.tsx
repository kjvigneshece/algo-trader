import { useEffect, useState, useCallback } from 'react'
import axios from 'axios'
import { RefreshCw, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { useTraderStore } from '../../store'
import { useOrders } from '../../hooks/useOrders'

import { getApi } from '../../lib/api'

const API = getApi

interface OptionRow {
  strike: number
  expiry: string
  ce: { oi: number; change_oi: number; iv: number; ltp: number; volume: number }
  pe: { oi: number; change_oi: number; iv: number; ltp: number; volume: number }
}

interface ChainData {
  symbol: string
  underlying: number
  expiry_dates: string[]
  selected_expiry: string
  lot_size: number
  pcr: number
  max_pain: number
  chain: OptionRow[]
  error?: string
}

function fmt(n: number) {
  if (n >= 1e7) return (n / 1e7).toFixed(1) + 'Cr'
  if (n >= 1e5) return (n / 1e5).toFixed(1) + 'L'
  if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K'
  return String(n)
}

export default function OptionsChain() {
  const { selectedSymbol, selectedInstrumentType, quote } = useTraderStore()
  const { placeOrder, refresh: refreshOrders } = useOrders()
  const [data, setData] = useState<ChainData | null>(null)
  const [loading, setLoading] = useState(false)
  const [expiry, setExpiry] = useState('')
  const [lastFetch, setLastFetch] = useState<Date | null>(null)

  const isIndex = selectedInstrumentType === 'INDEX'
  const underlying = quote?.ltp || data?.underlying || 0

  const fetchChain = useCallback(async (sym: string, exp?: string) => {
    setLoading(true)
    try {
      const url = `${API()}/api/market/options/${sym}${exp ? `?expiry=${encodeURIComponent(exp)}` : ''}`
      const r = await axios.get(url)
      setData(r.data)
      setLastFetch(new Date())
      if (r.data.selected_expiry && !exp) setExpiry(r.data.selected_expiry)
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    if (!selectedSymbol) return
    setData(null)
    setExpiry('')
    fetchChain(selectedSymbol)
    const timer = setInterval(() => fetchChain(selectedSymbol, expiry || undefined), 30000)
    return () => clearInterval(timer)
  }, [selectedSymbol])

  const handleExpiry = (e: string) => {
    setExpiry(e)
    fetchChain(selectedSymbol, e)
  }

  const trade = async (side: 'BUY' | 'SELL', strike: number, type: 'CE' | 'PE', ltp: number) => {
    const qty = data?.lot_size || 1
    await placeOrder({
      symbol: `${selectedSymbol} ${strike} ${type}`,
      instrument_type: type,
      side,
      quantity: qty,
      entry_price: ltp,
    })
    await refreshOrders()
  }

  if (!isIndex) {
    return (
      <div className="bg-gray-900 rounded-xl p-4 h-full flex items-center justify-center">
        <p className="text-gray-500 text-sm text-center">
          Select an Index (NIFTY, BANKNIFTY, FINNIFTY) to view options chain
        </p>
      </div>
    )
  }

  return (
    <div className="bg-gray-900 rounded-xl p-3 h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between mb-2 shrink-0">
        <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Options Chain</h2>
        <button onClick={() => fetchChain(selectedSymbol, expiry || undefined)}
          className="text-gray-500 hover:text-white transition-colors">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Stats row */}
      {data && !data.error && (
        <div className="grid grid-cols-3 gap-1.5 mb-2 shrink-0">
          <div className="bg-gray-800 rounded p-1.5 text-center">
            <div className="text-gray-500 text-xs">Spot</div>
            <div className="text-white text-xs font-bold">
              &#8377;{underlying.toLocaleString('en-IN')}
            </div>
          </div>
          <div className={`rounded p-1.5 text-center ${
            data.pcr >= 1.2 ? 'bg-green-900/50' : data.pcr <= 0.7 ? 'bg-red-900/50' : 'bg-gray-800'
          }`}>
            <div className="text-gray-400 text-xs">PCR</div>
            <div className={`text-xs font-bold flex items-center justify-center gap-0.5 ${
              data.pcr >= 1.2 ? 'text-green-400' : data.pcr <= 0.7 ? 'text-red-400' : 'text-white'
            }`}>
              {data.pcr >= 1.2 ? <TrendingUp className="w-3 h-3" /> :
               data.pcr <= 0.7 ? <TrendingDown className="w-3 h-3" /> :
               <Minus className="w-3 h-3" />}
              {data.pcr}
            </div>
          </div>
          <div className="bg-gray-800 rounded p-1.5 text-center">
            <div className="text-gray-500 text-xs">Max Pain</div>
            <div className="text-yellow-400 text-xs font-bold">
              {data.max_pain.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      )}

      {/* PCR interpretation */}
      {data && !data.error && (
        <div className={`text-xs px-2 py-1 rounded mb-2 shrink-0 ${
          data.pcr >= 1.2 ? 'bg-green-900/30 text-green-400' :
          data.pcr <= 0.7 ? 'bg-red-900/30 text-red-400' :
          'bg-gray-800 text-gray-400'
        }`}>
          PCR {data.pcr >= 1.2 ? '≥1.2 → Bullish sentiment' :
               data.pcr <= 0.7 ? '≤0.7 → Bearish sentiment' :
               '0.7–1.2 → Neutral'} · Lot: {data?.lot_size}
        </div>
      )}

      {/* Expiry selector */}
      {data?.expiry_dates && data.expiry_dates.length > 0 && (
        <div className="flex gap-1 mb-2 flex-wrap shrink-0">
          {data.expiry_dates.slice(0, 4).map(e => (
            <button key={e} onClick={() => handleExpiry(e)}
              className={`text-xs px-2 py-0.5 rounded transition-colors ${
                (expiry || data.selected_expiry) === e
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}>
              {e}
            </button>
          ))}
        </div>
      )}

      {/* Chain table */}
      {loading && !data && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-gray-500 text-xs animate-pulse">Loading options chain...</div>
        </div>
      )}

      {data?.error && (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="text-center space-y-1">
            <p className="text-red-400 text-xs">NSE API not available from cloud server</p>
            <p className="text-gray-500 text-xs">NSE blocks requests from non-Indian IPs.</p>
            <p className="text-gray-600 text-xs">Use AI Analysis tab for trade suggestions.</p>
          </div>
        </div>
      )}

      {data && !data.error && data.chain.length > 0 && (
        <div className="flex-1 overflow-y-auto text-xs">
          {/* Table header */}
          <div className="grid grid-cols-7 gap-0.5 text-gray-500 pb-1 sticky top-0 bg-gray-900">
            <div className="text-right">OI</div>
            <div className="text-right">IV</div>
            <div className="text-right col-span-1">CE</div>
            <div className="text-center font-bold text-gray-300">Strike</div>
            <div className="text-left col-span-1">PE</div>
            <div className="text-left">IV</div>
            <div className="text-left">OI</div>
          </div>

          {/* Filter to ±8 strikes from ATM */}
          {(() => {
            const atm = data.chain.reduce((prev, curr) =>
              Math.abs(curr.strike - underlying) < Math.abs(prev.strike - underlying) ? curr : prev
            )
            const atmIdx = data.chain.indexOf(atm)
            const visible = data.chain.slice(Math.max(0, atmIdx - 8), atmIdx + 9)
            return visible.map(row => {
              const isAtm = row.strike === atm.strike
              const itmCe = row.strike < underlying
              const itmPe = row.strike > underlying
              return (
                <div key={row.strike}
                  className={`grid grid-cols-7 gap-0.5 py-0.5 items-center border-b border-gray-800/50 ${
                    isAtm ? 'bg-blue-900/20' : ''
                  }`}>
                  {/* CE OI */}
                  <div className={`text-right ${itmCe ? 'text-gray-600' : 'text-gray-400'}`}>
                    {fmt(row.ce.oi)}
                  </div>
                  {/* CE IV */}
                  <div className="text-right text-gray-500">{row.ce.iv || '-'}</div>
                  {/* CE LTP + Buy button */}
                  <div className={`text-right ${itmCe ? 'text-gray-500' : 'text-green-400 font-medium'}`}>
                    <button onClick={() => trade('BUY', row.strike, 'CE', row.ce.ltp)}
                      className="hover:bg-green-900/40 px-1 rounded transition-colors w-full text-right">
                      {row.ce.ltp || '-'}
                    </button>
                  </div>
                  {/* Strike */}
                  <div className={`text-center font-bold ${
                    isAtm ? 'text-blue-300' : 'text-gray-300'
                  }`}>
                    {row.strike.toLocaleString('en-IN')}
                    {isAtm && <span className="ml-0.5 text-blue-400 text-xs">ATM</span>}
                  </div>
                  {/* PE LTP + Buy button */}
                  <div className={`text-left ${itmPe ? 'text-gray-500' : 'text-red-400 font-medium'}`}>
                    <button onClick={() => trade('BUY', row.strike, 'PE', row.pe.ltp)}
                      className="hover:bg-red-900/40 px-1 rounded transition-colors w-full text-left">
                      {row.pe.ltp || '-'}
                    </button>
                  </div>
                  {/* PE IV */}
                  <div className="text-left text-gray-500">{row.pe.iv || '-'}</div>
                  {/* PE OI */}
                  <div className={`text-left ${itmPe ? 'text-gray-600' : 'text-gray-400'}`}>
                    {fmt(row.pe.oi)}
                  </div>
                </div>
              )
            })
          })()}
        </div>
      )}

      {lastFetch && (
        <div className="text-gray-600 text-xs text-right mt-1 shrink-0">
          Updated {lastFetch.toLocaleTimeString('en-IN')}
        </div>
      )}
    </div>
  )
}
