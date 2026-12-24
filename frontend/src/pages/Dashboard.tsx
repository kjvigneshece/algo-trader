import { useState, useCallback, useEffect, useRef } from 'react'
import { Toaster } from 'react-hot-toast'
import axios from 'axios'
import { useTraderStore } from '../store'
import { useMarketData } from '../hooks/useMarketData'
import { useOrders } from '../hooks/useOrders'
import LiveChart from '../components/Chart/LiveChart'
import PositionsPanel from '../components/Orders/PositionsPanel'
import { Search } from 'lucide-react'

import { getApi } from '../lib/api'

const API = getApi
const INTERVALS = ['1m', '5m', '15m', '30m', '1h', '1d']

const TYPE_COLOR: Record<string, string> = {
  INDEX: 'bg-blue-900 text-blue-200',
  STOCK: 'bg-green-900 text-green-200',
  COMMODITY: 'bg-yellow-900 text-yellow-200',
}

const DEFAULT_SUGGESTIONS = [
  { symbol: 'NIFTY',     type: 'INDEX' },
  { symbol: 'BANKNIFTY', type: 'INDEX' },
  { symbol: 'FINNIFTY',  type: 'INDEX' },
  { symbol: 'SENSEX',    type: 'INDEX' },
  { symbol: 'RELIANCE',  type: 'STOCK' },
  { symbol: 'TCS',       type: 'STOCK' },
  { symbol: 'HDFCBANK',  type: 'STOCK' },
  { symbol: 'ICICIBANK', type: 'STOCK' },
  { symbol: 'INFY',      type: 'STOCK' },
  { symbol: 'GOLD',      type: 'COMMODITY' },
  { symbol: 'SILVER',    type: 'COMMODITY' },
  { symbol: 'CRUDEOIL',  type: 'COMMODITY' },
]

export default function Dashboard() {
  const { selectedSymbol, selectedInterval, analysis, quote, setInterval, setSymbol,
          openOrders, todaysOrders } = useTraderStore()
  const { candles, source, loading, lastUpdated } = useMarketData()
  const { } = useOrders()
  const [showTradeForm, setShowTradeForm] = useState(false)
  const [tradeDefaults, setTradeDefaults] = useState<{ dir?: 'CE' | 'PE'; entry?: number; target?: number; sl?: number }>({})

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<{ symbol: string; type: string }[]>([])
  const [searchFocused, setSearchFocused] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); return }
    const t = setTimeout(() => {
      axios.get(`${API()}/api/market/search?q=${encodeURIComponent(searchQuery.trim().toUpperCase())}`)
        .then(r => setSearchResults(Array.isArray(r.data) ? r.data : []))
        .catch(() => setSearchResults([]))
    }, 300)
    return () => clearTimeout(t)
  }, [searchQuery])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchResults([])
        setSearchQuery('')
        setSearchFocused(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const selectSymbol = (sym: string, type: string) => {
    setSymbol(sym, type)
    setSearchQuery('')
    setSearchResults([])
    setSearchFocused(false)
  }

  const handleAITrade = useCallback((dir: 'CE' | 'PE', entry: number, target: number, sl: number) => {
    setTradeDefaults({ dir, entry, target, sl })
    setShowTradeForm(true)
  }, [])

  const pnlChange = quote?.change_pct || 0
  const dropdownItems = searchQuery.trim() ? searchResults : DEFAULT_SUGGESTIONS

  // Orders for current symbol: open positions + today's closed trades
  const chartOrders = [
    ...openOrders.filter(o => o.symbol === selectedSymbol),
    ...todaysOrders.filter(o => o.symbol === selectedSymbol && o.status === 'COMPLETE' && o.exit_price != null),
  ]

  const searchBar = (
    <div ref={searchRef} className="relative shrink-0 w-40 sm:w-52">
      <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-gray-500 pointer-events-none" />
      <input
        className="w-full bg-gray-800 text-xs pl-7 pr-2 py-1.5 rounded-lg border border-gray-700 focus:border-blue-500 outline-none text-white placeholder-gray-500"
        placeholder="Search symbol…"
        value={searchQuery}
        onChange={e => setSearchQuery(e.target.value)}
        onFocus={() => setSearchFocused(true)}
      />
      {searchFocused && (
        <div className="absolute z-30 w-60 mt-1 bg-gray-800 border border-gray-700 rounded-lg shadow-xl max-h-72 overflow-y-auto">
          {dropdownItems.map(r => (
            <button key={r.symbol} onClick={() => selectSymbol(r.symbol, r.type)}
              className="w-full text-left px-3 py-2 hover:bg-gray-700 flex justify-between items-center text-sm">
              <span className="text-white font-medium">{r.symbol}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded ${TYPE_COLOR[r.type] || 'bg-gray-700 text-gray-300'}`}>{r.type}</span>
            </button>
          ))}
          {searchQuery.trim() && searchResults.length === 0 && (
            <div className="px-3 py-2 text-gray-500 text-xs">No results for "{searchQuery}"</div>
          )}
        </div>
      )}
    </div>
  )

  const symbolInfo = (
    <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
      <span className="font-bold text-white text-sm truncate">{selectedSymbol}</span>
      {quote && (
        <>
          <span className="font-bold text-white text-sm">
            ₹{quote.ltp.toLocaleString('en-IN')}
          </span>
          <span className={`text-xs font-medium ${pnlChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {pnlChange >= 0 ? '+' : ''}{pnlChange.toFixed(2)}%
          </span>
        </>
      )}
      <span className="flex items-center gap-1 text-xs text-gray-500 ml-1 shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse inline-block" />
        <span className="hidden sm:inline">
          {lastUpdated
            ? lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            : 'Live'}
        </span>
        <span className="sm:hidden">
          {lastUpdated
            ? lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
            : 'Live'}
        </span>
      </span>
    </div>
  )

  const intervalButtons = (extra: string) => (
    <div className={`flex gap-1 ${extra}`}>
      {INTERVALS.map(iv => (
        <button key={iv} onClick={() => setInterval(iv)}
          className={`px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
            selectedInterval === iv ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
          }`}>
          {iv}
        </button>
      ))}
    </div>
  )

  const chart = loading ? (
    <div className="h-full flex items-center justify-center bg-gray-900 rounded-xl">
      <div className="text-gray-500 text-sm animate-pulse">Loading chart…</div>
    </div>
  ) : (
    <LiveChart candles={candles} indicators={analysis?.indicators || null}
      symbol={selectedSymbol} interval={selectedInterval} source={source} orders={chartOrders}
      patterns={analysis?.patterns} suggestion={analysis?.suggestion} />
  )


  return (
    <div className="h-full flex flex-col bg-gray-950 overflow-hidden">
      <Toaster position="top-right" toastOptions={{ style: { background: '#1f2937', color: '#fff' } }} />

      {/* Header */}
      <header className="flex items-center gap-2 px-3 py-2 bg-gray-900 border-b border-gray-800 shrink-0">
        {searchBar}
        {symbolInfo}
        {intervalButtons('hidden md:flex ml-auto flex-wrap justify-end')}
      </header>

      {/* Mobile interval row */}
      <div className="flex md:hidden overflow-x-auto gap-1 px-3 py-1.5 bg-gray-900 border-b border-gray-800 shrink-0">
        {intervalButtons('')}
      </div>

      {/* Mobile layout: chart top, panel below */}
      <div className="flex flex-col flex-1 overflow-y-auto md:hidden">
        <div className="h-52 shrink-0 p-2">{chart}</div>
        <PositionsPanel
          onTrade={handleAITrade}
          showTradeForm={showTradeForm}
          tradeDefaults={tradeDefaults}
          onFormClose={() => setShowTradeForm(false)}
          mode="bar"
        />
      </div>

      {/* Desktop layout: chart left, panel right */}
      <div className="hidden md:flex flex-1 overflow-hidden gap-2 p-2">
        <div className="flex-1 min-w-0 overflow-hidden">
          {chart}
        </div>
        <div className="w-80 flex-shrink-0 h-full overflow-hidden rounded-xl">
          <PositionsPanel
            onTrade={handleAITrade}
            showTradeForm={showTradeForm}
            tradeDefaults={tradeDefaults}
            onFormClose={() => setShowTradeForm(false)}
            mode="sidebar"
          />
        </div>
      </div>
    </div>
  )
}
