import { useState, useEffect } from 'react'
import axios from 'axios'
import { Search } from 'lucide-react'
import { useTraderStore } from '../../store'
import type { InstrumentOption } from '../../types'

import { getApi } from '../../lib/api'

const API = getApi
const QUICK = [
  { symbol: 'NIFTY', type: 'INDEX' as const }, { symbol: 'BANKNIFTY', type: 'INDEX' as const },
  { symbol: 'FINNIFTY', type: 'INDEX' as const }, { symbol: 'SENSEX', type: 'INDEX' as const },
  { symbol: 'RELIANCE', type: 'STOCK' as const }, { symbol: 'TCS', type: 'STOCK' as const },
  { symbol: 'INFY', type: 'STOCK' as const }, { symbol: 'HDFCBANK', type: 'STOCK' as const },
  { symbol: 'GOLD', type: 'COMMODITY' as const }, { symbol: 'CRUDEOIL', type: 'COMMODITY' as const },
]
const TYPE_COLOR: Record<string, string> = {
  INDEX: 'bg-blue-900 text-blue-200', STOCK: 'bg-green-900 text-green-200', COMMODITY: 'bg-yellow-900 text-yellow-200',
}

export default function InstrumentSelector() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<InstrumentOption[]>([])
  const { selectedSymbol, setSymbol } = useTraderStore()

  useEffect(() => {
    if (!query.trim()) { setResults([]); return }
    const t = setTimeout(() => {
      axios.get(`${API()}/api/market/search?q=${encodeURIComponent(query.trim().toUpperCase())}`)
        .then(r => setResults(Array.isArray(r.data) ? r.data : []))
        .catch(() => setResults([]))
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  const select = (sym: string, type: string) => { setSymbol(sym, type); setQuery(''); setResults([]) }

  return (
    <div className="bg-gray-900 rounded-xl p-4 h-full">
      <h2 className="text-sm font-semibold text-gray-400 mb-3 uppercase tracking-wide">Instruments</h2>
      <div className="relative mb-4">
        <Search className="absolute left-2 top-2 w-4 h-4 text-gray-500" />
        <input className="w-full bg-gray-800 text-sm pl-8 pr-3 py-2 rounded-lg border border-gray-700 focus:border-blue-500 outline-none"
          placeholder="Search symbol..." value={query} onChange={e => setQuery(e.target.value)} />
        {results.length > 0 && (
          <div className="absolute z-10 w-full mt-1 bg-gray-800 border border-gray-700 rounded-lg shadow-xl">
            {results.map(r => (
              <button key={r.symbol} onClick={() => select(r.symbol, r.type)}
                className="w-full text-left px-3 py-2 hover:bg-gray-700 flex justify-between items-center text-sm">
                <span>{r.symbol}</span>
                <span className={`text-xs px-1.5 py-0.5 rounded ${TYPE_COLOR[r.type]}`}>{r.type}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-1">
        {QUICK.map(item => (
          <button key={item.symbol} onClick={() => select(item.symbol, item.type)}
            className={`w-full text-left px-3 py-2 rounded-lg text-sm flex justify-between items-center transition-colors ${
              selectedSymbol === item.symbol ? 'bg-blue-600 text-white' : 'hover:bg-gray-800 text-gray-300'}`}>
            <span className="font-medium">{item.symbol}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded ${TYPE_COLOR[item.type]}`}>{item.type}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
