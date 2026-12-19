import { useState, useCallback } from 'react'
import { Toaster } from 'react-hot-toast'
import { useTraderStore } from '../store'
import { useMarketData } from '../hooks/useMarketData'
import { useOrders } from '../hooks/useOrders'
import InstrumentSelector from '../components/Screener/InstrumentSelector'
import LiveChart from '../components/Chart/LiveChart'
import AIPanel from '../components/Analysis/AIPanel'
import OrderBook from '../components/Orders/OrderBook'
import PnLDashboard from '../components/Orders/PnLDashboard'

const INTERVALS = ['1m','5m','15m','30m','1h','1d']

export default function Dashboard() {
  const { selectedSymbol, selectedInterval, analysis, quote, setInterval } = useTraderStore()
  const { candles, loading } = useMarketData()
  const [showTradeForm, setShowTradeForm] = useState(false)
  const [tradeDefaults, setTradeDefaults] = useState<{ dir?: 'CE'|'PE'; entry?: number; target?: number; sl?: number }>({})
  const handleAITrade = useCallback((dir: 'CE'|'PE', entry: number, target: number, sl: number) => {
    setTradeDefaults({ dir, entry, target, sl }); setShowTradeForm(true)
  }, [])
  const pnlChange = quote?.change_pct || 0
  return (
    <div className="h-screen flex flex-col bg-gray-950 overflow-hidden">
      <Toaster position="top-right" toastOptions={{ style: { background: '#1f2937', color: '#fff' } }} />
      <header className="flex items-center gap-4 px-4 py-2 bg-gray-900 border-b border-gray-800 shrink-0">
        <span className="text-blue-400 font-bold text-lg">AlgoTrader</span>
        <div className="flex items-center gap-2">
          <span className="font-bold text-white">{selectedSymbol}</span>
          {quote && (<>
            <span className="text-xl font-bold text-white">&#8377;{quote.ltp.toLocaleString('en-IN')}</span>
            <span className={`text-sm font-medium ${pnlChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>{pnlChange >= 0 ? '+' : ''}{pnlChange.toFixed(2)}%</span>
          </>)}
        </div>
        <div className="flex gap-1 ml-auto">
          {INTERVALS.map(iv => (
            <button key={iv} onClick={() => setInterval(iv)}
              className={`px-2 py-1 rounded text-xs font-medium transition-colors ${selectedInterval === iv ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'}`}>{iv}</button>
          ))}
        </div>
      </header>
      <div className="flex flex-1 overflow-hidden gap-2 p-2">
        <div className="w-44 shrink-0"><InstrumentSelector /></div>
        <div className="flex-1 min-w-0">
          {loading ? (
            <div className="h-full flex items-center justify-center bg-gray-900 rounded-xl"><div className="text-gray-500 text-sm animate-pulse">Loading chart...</div></div>
          ) : (
            <LiveChart candles={candles} indicators={analysis?.indicators || null} symbol={selectedSymbol} interval={selectedInterval} />
          )}
        </div>
        <div className="w-72 shrink-0 flex flex-col gap-2 overflow-hidden">
          <div className="flex-1 overflow-hidden"><AIPanel onTrade={handleAITrade} /></div>
          <div className="h-56 overflow-hidden">
            <OrderBook showForm={showTradeForm} defaultDir={tradeDefaults.dir} defaultEntry={tradeDefaults.entry}
              defaultTarget={tradeDefaults.target} defaultSl={tradeDefaults.sl} onFormClose={() => setShowTradeForm(false)} />
          </div>
        </div>
      </div>
      <div className="h-32 shrink-0 px-2 pb-2"><PnLDashboard /></div>
    </div>
  )
}
