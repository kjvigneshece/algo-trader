import { useState } from 'react'
import { RefreshCw, ChevronDown, ChevronUp } from 'lucide-react'
import { useTraderStore } from '../../store'
import { useOrders } from '../../hooks/useOrders'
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

export default function PositionsPanel() {
  const { openOrders, todaysOrders, symbolQuotes } = useTraderStore()
  const { refresh, closeOrder, cancelOrder } = useOrders()
  const [tab, setTab] = useState<'positions' | 'orders' | 'trades'>('positions')
  const [collapsed, setCollapsed] = useState(false)

  const closedToday = todaysOrders.filter(o => o.status === 'COMPLETE')
  const totalActivePnl = openOrders.reduce((sum, o) => sum + getLivePnl(o, symbolQuotes), 0)

  if (collapsed) {
    return (
      <div className="bg-gray-900 border-t border-gray-800 px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-gray-400">Positions <span className="text-white font-bold">{openOrders.length}</span></span>
          <span className="text-gray-400">Active PnL:
            <span className={`ml-1 font-bold ${totalActivePnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {totalActivePnl >= 0 ? '+' : ''}₹{totalActivePnl.toFixed(2)}
            </span>
          </span>
        </div>
        <button onClick={() => setCollapsed(false)} className="text-gray-400 hover:text-white">
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="bg-gray-900 border-t border-gray-800 flex flex-col shrink-0" style={{ height: '220px' }}>
      {/* Tab bar */}
      <div className="flex items-center gap-1 px-3 pt-2 pb-0 shrink-0">
        {([
          { key: 'positions', label: 'Positions', count: openOrders.length },
          { key: 'orders',    label: 'Orders',    count: openOrders.length },
          { key: 'trades',    label: "Today's Trades", count: closedToday.length },
        ] as const).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === t.key
                ? 'text-blue-400 border-b-2 border-blue-400'
                : 'text-gray-500 hover:text-gray-300'
            }`}>
            {t.label}
            {t.count > 0 && (
              <span className={`ml-1 px-1 rounded text-xs ${tab === t.key ? 'bg-blue-900 text-blue-300' : 'bg-gray-800 text-gray-400'}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <button onClick={refresh} className="text-gray-500 hover:text-gray-300"><RefreshCw className="w-3.5 h-3.5" /></button>
          <button onClick={() => setCollapsed(true)} className="text-gray-500 hover:text-gray-300"><ChevronDown className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="border-b border-gray-800 mx-3 mt-1" />

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-3 py-2">

        {/* Positions tab */}
        {tab === 'positions' && (
          openOrders.length === 0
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
                          <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${order.side === 'BUY' ? 'bg-green-900/60 text-green-300' : 'bg-red-900/60 text-red-300'}`}>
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
        )}

        {/* Orders tab */}
        {tab === 'orders' && (
          openOrders.length === 0
            ? <p className="text-gray-600 text-xs text-center py-6">No open orders</p>
            : <table className="w-full text-xs">
                <thead><tr className="text-gray-500 border-b border-gray-800">
                  {['Symbol','Side','Qty','Entry','Target','SL','LTP','PnL',''].map(h => (
                    <th key={h} className="pb-1 pr-3 text-left font-normal">{h}</th>
                  ))}
                </tr></thead>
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
                        <td className="py-1">
                          <button onClick={() => closeOrder(order.id, ltp)}
                            className="px-1.5 py-0.5 bg-blue-700 hover:bg-blue-600 rounded text-xs">Close</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
        )}

        {/* Today's Trades tab */}
        {tab === 'trades' && (
          closedToday.length === 0
            ? <p className="text-gray-600 text-xs text-center py-6">No completed trades today</p>
            : <table className="w-full text-xs">
                <thead><tr className="text-gray-500 border-b border-gray-800">
                  {['Symbol','Side','Qty','Entry','Exit','PnL','Time'].map(h => (
                    <th key={h} className="pb-1 pr-3 text-left font-normal">{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {closedToday.map(order => (
                    <tr key={order.id} className="border-b border-gray-800/40">
                      <td className="py-1 pr-3 font-bold text-white">{order.symbol}</td>
                      <td className={`py-1 pr-3 font-semibold ${order.side === 'BUY' ? 'text-green-400' : 'text-red-400'}`}>{order.side}</td>
                      <td className="py-1 pr-3 text-gray-300">{order.quantity}</td>
                      <td className="py-1 pr-3 text-gray-300">₹{order.entry_price}</td>
                      <td className="py-1 pr-3 text-gray-300">{order.exit_price ? `₹${order.exit_price}` : '—'}</td>
                      <td className={`py-1 pr-3 font-bold ${(order.pnl ?? 0) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {(order.pnl ?? 0) >= 0 ? '+' : ''}₹{(order.pnl ?? 0).toFixed(2)}
                      </td>
                      <td className="py-1 text-gray-500 whitespace-nowrap">
                        {order.closed_at ? new Date(order.closed_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
        )}
      </div>

      {/* Total PnL footer */}
      {openOrders.length > 0 && (
        <div className="border-t border-gray-800 px-4 py-1.5 flex items-center justify-between shrink-0">
          <span className="text-xs text-gray-500">Total Active PnL</span>
          <span className={`text-sm font-bold ${totalActivePnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {totalActivePnl >= 0 ? '+' : ''}₹{totalActivePnl.toFixed(2)}
          </span>
        </div>
      )}
    </div>
  )
}
