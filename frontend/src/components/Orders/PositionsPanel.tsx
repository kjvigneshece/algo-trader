import { useState, useEffect } from 'react'
import { RefreshCw, ChevronDown, ChevronUp, BrainCircuit, Layers, Briefcase, List } from 'lucide-react'
import { useTraderStore } from '../../store'
import { useOrders } from '../../hooks/useOrders'
import AIPanel from '../Analysis/AIPanel'
import OptionsChain from '../Options/OptionsChain'
import OrderBook from './OrderBook'
import type { Order } from '../../types'

function getLivePnl(order: Order, symbolQuotes: Record<string, number>): number {
  const ltp = symbolQuotes[order.symbol]
  if (!ltp) return order.pnl ?? 0
  const diff = order.side === 'BUY' ? ltp - order.entry_price : order.entry_price - ltp
  return Math.round(diff * order.quantity * 100) / 100
}

function getLtp(order: Order, symbolQuotes: Record<string, number>): number {
  return symbolQuotes[order.symbol] ?? order.entry_price
}

type Tab = 'ai' | 'options' | 'positions' | 'orders'

interface Props {
  onTrade: (dir: 'CE' | 'PE', entry: number, target: number, sl: number) => void
  showTradeForm: boolean
  tradeDefaults: { dir?: 'CE' | 'PE'; entry?: number; target?: number; sl?: number }
  onFormClose: () => void
  mode?: 'bar' | 'sidebar'   // bar = bottom panel (mobile), sidebar = right column (desktop)
}

export default function PositionsPanel({ onTrade, showTradeForm, tradeDefaults, onFormClose, mode = 'bar' }: Props) {
  const { openOrders, symbolQuotes } = useTraderStore()
  const { refresh, closeOrder, cancelOrder } = useOrders()
  const [tab, setTab] = useState<Tab>('ai')
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => { refresh() }, [])

  // Auto-switch to orders tab when trade form is triggered
  useEffect(() => {
    if (showTradeForm) setTab('orders')
  }, [showTradeForm])

  const totalActivePnl = openOrders.reduce((sum, o) => sum + getLivePnl(o, symbolQuotes), 0)

  const TABS = [
    { key: 'ai'        as Tab, label: 'AI Analysis', icon: <BrainCircuit className="w-3.5 h-3.5" /> },
    { key: 'options'   as Tab, label: 'Options',     icon: <Layers className="w-3.5 h-3.5" /> },
    { key: 'positions' as Tab, label: 'Positions',   icon: <Briefcase className="w-3.5 h-3.5" />, count: openOrders.length },
    { key: 'orders'    as Tab, label: 'Orders',      icon: <List className="w-3.5 h-3.5" />,     count: openOrders.length },
  ]

  if (collapsed && mode === 'bar') {
    return (
      <div className="bg-gray-900 border-t border-gray-800 px-3 py-2 flex items-center gap-3 shrink-0">
        <div className="flex gap-1">
          {TABS.map(t => (
            <button key={t.key} onClick={() => { setTab(t.key); setCollapsed(false) }}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs text-gray-500 hover:text-gray-200 hover:bg-gray-800">
              {t.icon}
              <span>{t.label}</span>
              {t.count != null && t.count > 0 && (
                <span className="bg-gray-700 text-gray-300 px-1 rounded text-xs">{t.count}</span>
              )}
            </button>
          ))}
        </div>
        {openOrders.length > 0 && (
          <span className={`text-xs font-bold ml-auto mr-2 ${totalActivePnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {totalActivePnl >= 0 ? '+' : ''}₹{totalActivePnl.toFixed(2)}
          </span>
        )}
        <button onClick={() => setCollapsed(false)} className="text-gray-500 hover:text-white ml-auto">
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>
    )
  }

  const isSidebar = mode === 'sidebar'

  return (
    <div className={`bg-gray-900 flex flex-col ${
      isSidebar
        ? 'h-full border-l border-gray-800 rounded-xl overflow-hidden'
        : 'border-t border-gray-800 shrink-0'
    }`}
      style={!isSidebar ? { height: '300px' } : undefined}
    >
      {/* Tab bar */}
      <div className="flex items-center px-2 pt-1 shrink-0 border-b border-gray-800">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 transition-colors ${
              tab === t.key
                ? 'text-blue-400 border-blue-500'
                : 'text-gray-500 border-transparent hover:text-gray-300'
            }`}>
            {t.icon}
            {t.label}
            {t.count != null && t.count > 0 && (
              <span className={`px-1 rounded text-xs ${tab === t.key ? 'bg-blue-900 text-blue-300' : 'bg-gray-800 text-gray-400'}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1 pr-1">
          {openOrders.length > 0 && (
            <span className={`text-xs font-bold mr-2 ${totalActivePnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {totalActivePnl >= 0 ? '+' : ''}₹{totalActivePnl.toFixed(2)}
            </span>
          )}
          <button onClick={refresh} className="p-1 text-gray-500 hover:text-gray-300"><RefreshCw className="w-3 h-3" /></button>
          {!isSidebar && (
            <button onClick={() => setCollapsed(true)} className="p-1 text-gray-500 hover:text-gray-300"><ChevronDown className="w-4 h-4" /></button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">

        {tab === 'ai' && (
          <div className="h-full overflow-y-auto">
            <AIPanel onTrade={onTrade} />
          </div>
        )}

        {tab === 'options' && (
          <div className="h-full overflow-y-auto">
            <OptionsChain />
          </div>
        )}

        {tab === 'positions' && (
          <div className="h-full overflow-y-auto px-3 py-2">
            {openOrders.length === 0
              ? <p className="text-gray-600 text-xs text-center py-6">No open positions</p>
              : <div className="space-y-2">
                  {openOrders.map(order => {
                    const ltp = getLtp(order, symbolQuotes)
                    const pnl = getLivePnl(order, symbolQuotes)
                    const roe = order.entry_price > 0
                      ? ((pnl / (order.entry_price * order.quantity)) * 100).toFixed(2)
                      : '0.00'
                    return (
                      <div key={order.id} className="bg-gray-800 rounded-lg p-2.5 text-xs">
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-sm">{order.symbol}</span>
                            <span className={`px-1.5 py-0.5 rounded font-semibold ${order.side === 'BUY' ? 'bg-green-900/60 text-green-300' : 'bg-red-900/60 text-red-300'}`}>
                              {order.side === 'BUY' ? 'Long' : 'Short'}
                            </span>
                            <span className="text-gray-500">{order.instrument_type}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="text-right">
                              <div className={`font-bold text-sm ${pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                {pnl >= 0 ? '+' : ''}₹{pnl.toFixed(2)}
                              </div>
                              <div className={`text-xs ${parseFloat(roe) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                {parseFloat(roe) >= 0 ? '+' : ''}{roe}%
                              </div>
                            </div>
                            <button onClick={() => closeOrder(order.id, ltp)}
                              className="px-2 py-1 bg-blue-700 hover:bg-blue-600 rounded text-xs font-medium">
                              Close
                            </button>
                            <button onClick={() => cancelOrder(order.id)}
                              className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-red-400">
                              Cancel
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-x-3 text-gray-400">
                          <span>Qty: <span className="text-white">{order.quantity}</span></span>
                          <span>Entry: <span className="text-white">₹{order.entry_price.toLocaleString('en-IN')}</span></span>
                          <span>LTP: <span className="text-white">₹{ltp.toLocaleString('en-IN')}</span></span>
                          <span>TGT: <span className="text-green-400">{order.target_price ? `₹${order.target_price}` : '—'}</span></span>
                        </div>
                      </div>
                    )
                  })}
                </div>
            }
          </div>
        )}

        {tab === 'orders' && (
          <div className="h-full overflow-y-auto px-3 py-2">
            {showTradeForm && (
              <div className="mb-3">
                <OrderBook
                  showForm={true}
                  defaultDir={tradeDefaults.dir}
                  defaultEntry={tradeDefaults.entry}
                  defaultTarget={tradeDefaults.target}
                  defaultSl={tradeDefaults.sl}
                  onFormClose={onFormClose}
                />
              </div>
            )}
            {openOrders.length === 0
              ? <p className="text-gray-600 text-xs text-center py-4">No open orders</p>
              : <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-500 border-b border-gray-800">
                      {['Symbol','Side','Qty','Entry','Target','SL','LTP','PnL',''].map(h => (
                        <th key={h} className="pb-1 pr-3 text-left font-normal whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {openOrders.map(order => {
                      const ltp = getLtp(order, symbolQuotes)
                      const pnl = getLivePnl(order, symbolQuotes)
                      return (
                        <tr key={order.id} className="border-b border-gray-800/40">
                          <td className="py-1 pr-3 font-bold text-white">{order.symbol}</td>
                          <td className={`py-1 pr-3 font-semibold ${order.side === 'BUY' ? 'text-green-400' : 'text-red-400'}`}>{order.side}</td>
                          <td className="py-1 pr-3 text-gray-300">{order.quantity}</td>
                          <td className="py-1 pr-3 text-gray-300">₹{order.entry_price}</td>
                          <td className="py-1 pr-3 text-green-400">{order.target_price ? `₹${order.target_price}` : '—'}</td>
                          <td className="py-1 pr-3 text-red-400">{order.sl_price ? `₹${order.sl_price}` : '—'}</td>
                          <td className="py-1 pr-3 text-white">₹{ltp.toLocaleString('en-IN')}</td>
                          <td className={`py-1 pr-3 font-bold ${pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                            {pnl >= 0 ? '+' : ''}₹{pnl.toFixed(2)}
                          </td>
                          <td className="py-1 flex gap-1">
                            <button onClick={() => closeOrder(order.id, ltp)}
                              className="px-1.5 py-0.5 bg-blue-700 hover:bg-blue-600 rounded">Close</button>
                            <button onClick={() => cancelOrder(order.id)}
                              className="px-1.5 py-0.5 bg-gray-700 hover:bg-gray-600 rounded text-red-400">X</button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
            }
          </div>
        )}
      </div>
    </div>
  )
}
