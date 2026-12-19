import { useState, useCallback } from 'react'
import { Toaster } from 'react-hot-toast'
import { BarChart2, BrainCircuit, BookOpen } from 'lucide-react'
import { useTraderStore } from '../store'
import { useMarketData } from '../hooks/useMarketData'
import { useOrders } from '../hooks/useOrders'
import InstrumentSelector from '../components/Screener/InstrumentSelector'
import LiveChart from '../components/Chart/LiveChart'
import AIPanel from '../components/Analysis/AIPanel'
import OrderBook from '../components/Orders/OrderBook'
import PnLDashboard from '../components/Orders/PnLDashboard'

const INTERVALS = ['1m', '5m', '15m', '30m', '1h', '1d']
type MobileTab = 'chart' | 'ai' | 'orders'

export default function Dashboard() {
  const { selectedSymbol, selectedInterval, analysis, quote, setInterval } = useTraderStore()
  const { candles, loading } = useMarketData()
  const [showTradeForm, setShowTradeForm] = useState(false)
  const [tradeDefaults, setTradeDefaults] = useState<{ dir?: 'CE' | 'PE'; entry?: number; target?: number; sl?: number }>({})
  const [mobileTab, setMobileTab] = useState<MobileTab>('chart')

  const handleAITrade = useCallback((dir: 'CE' | 'PE', entry: number, target: number, sl: number) => {
    setTradeDefaults({ dir, entry, target, sl })
    setShowTradeForm(true)
    setMobileTab('orders')
  }, [])

  const pnlChange = quote?.change_pct || 0

  return (
    <div className="h-full flex flex-col bg-gray-950 overflow-hidden">
      <Toaster position="top-right" toastOptions={{ style: { background: '#1f2937', color: '#fff' } }} />

      {/* Header: symbol price + intervals */}
      <header className="flex items-center gap-2 px-3 py-2 bg-gray-900 border-b border-gray-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-white text-sm truncate">{selectedSymbol}</span>
          {quote && (
            <>
              <span className="font-bold text-white hidden sm:inline">
                &#8377;{quote.ltp.toLocaleString('en-IN')}
              </span>
              <span className={`text-xs font-medium hidden sm:inline ${pnlChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {pnlChange >= 0 ? '+' : ''}{pnlChange.toFixed(2)}%
              </span>
            </>
          )}
        </div>
        <div className="flex gap-1 ml-auto flex-wrap justify-end">
          {INTERVALS.map(iv => (
            <button key={iv} onClick={() => setInterval(iv)}
              className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                selectedInterval === iv ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}>
              {iv}
            </button>
          ))}
        </div>
      </header>

      {/* Mobile tab switcher */}
      <div className="flex md:hidden gap-1 px-2 py-1.5 bg-gray-900 border-b border-gray-800 shrink-0">
        {([
          { key: 'chart', label: 'Chart', icon: BarChart2 },
          { key: 'ai', label: 'AI Analysis', icon: BrainCircuit },
          { key: 'orders', label: 'Orders', icon: BookOpen },
        ] as { key: MobileTab; label: string; icon: any }[]).map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setMobileTab(key)}
            className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              mobileTab === key ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400'
            }`}>
            <Icon className="w-3.5 h-3.5" />{label}
          </button>
        ))}
      </div>

      {/* Main layout */}
      <div className="flex flex-1 overflow-hidden gap-2 p-2">

        {/* Left: Instrument selector — desktop always, mobile only on chart tab */}
        <div className={`w-44 shrink-0 ${mobileTab !== 'chart' ? 'hidden md:block' : ''}`}>
          <InstrumentSelector />
        </div>

        {/* Center: Chart — desktop always, mobile only on chart tab */}
        <div className={`flex-1 min-w-0 flex-col ${mobileTab !== 'chart' ? 'hidden md:flex' : 'flex'}`}>
          {loading ? (
            <div className="h-full flex items-center justify-center bg-gray-900 rounded-xl">
              <div className="text-gray-500 text-sm animate-pulse">Loading chart...</div>
            </div>
          ) : (
            <LiveChart candles={candles} indicators={analysis?.indicators || null}
              symbol={selectedSymbol} interval={selectedInterval} />
          )}
        </div>

        {/* Right: AI + Orders — desktop always, mobile on ai/orders tab */}
        <div className={`w-full md:w-72 shrink-0 flex flex-col gap-2 overflow-hidden ${
          mobileTab !== 'ai' && mobileTab !== 'orders' ? 'hidden md:flex' : 'flex'
        }`}>
          <div className={`flex-1 overflow-hidden ${mobileTab === 'orders' ? 'hidden md:block' : ''}`}>
            <AIPanel onTrade={handleAITrade} />
          </div>
          <div className={`md:h-56 overflow-hidden ${mobileTab === 'ai' ? 'hidden md:block' : 'flex-1 md:flex-none'}`}>
            <OrderBook
              showForm={showTradeForm}
              defaultDir={tradeDefaults.dir}
              defaultEntry={tradeDefaults.entry}
              defaultTarget={tradeDefaults.target}
              defaultSl={tradeDefaults.sl}
              onFormClose={() => setShowTradeForm(false)}
            />
          </div>
        </div>
      </div>

      {/* Bottom PnL — desktop always, mobile only on chart tab */}
      <div className={`h-32 shrink-0 px-2 pb-2 ${mobileTab !== 'chart' ? 'hidden md:block' : ''}`}>
        <PnLDashboard />
      </div>
    </div>
  )
}
