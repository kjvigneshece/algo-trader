import { useState, useEffect } from 'react'
import { RefreshCw, ChevronDown, ChevronUp, BrainCircuit, Layers, Briefcase, List, Pencil, Check, X, Bot } from 'lucide-react'
import { useTraderStore } from '../../store'
import { useOrders } from '../../hooks/useOrders'
import { subscribe } from '../../lib/events'
import AIPanel from '../Analysis/AIPanel'
import OptionsChain from '../Options/OptionsChain'
import OrderBook from './OrderBook'
import AlgoPanel from '../Algo/AlgoPanel'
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

type Tab = 'ai' | 'options' | 'positions' | 'orders' | 'algo'

interface Props {
  onTrade: (dir: 'CE' | 'PE', entry: number, target: number, sl: number) => void
  showTradeForm: boolean
  tradeDefaults: { dir?: 'CE' | 'PE'; entry?: number; target?: number; sl?: number }
  onFormClose: () => void
  mode?: 'bar' | 'sidebar'
}

export default function PositionsPanel({ onTrade, showTradeForm, tradeDefaults, onFormClose, mode = 'bar' }: Props) {
  const { openOrders, symbolQuotes } = useTraderStore()
  const { refresh, checkSl, closeOrder, cancelOrder, editOrder } = useOrders()
  const [tab, setTab] = useState<Tab>('ai')
  const [collapsed, setCollapsed] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editFields, setEditFields] = useState({ entry_price: 0, target_price: 0, sl_price: 0 })

  useEffect(() => {
    refresh()
    // SL/target check still uses a small interval since it needs current prices
    const slTimer = setInterval(checkSl, 15_000)
    // Live push: when algo places an order, refresh immediately
    const unsubPositions = subscribe('positions', () => refresh())
    return () => { clearInterval(slTimer); unsubPositions() }
  }, [])

  useEffect(() => {
    if (showTradeForm) setTab('orders')
  }, [showTradeForm])

  useEffect(() => {
    if (tab === 'positions') refresh()
  }, [tab])

  const livePositions = openOrders.filter(o => o.status === 'OPEN')
  const pendingOrders = openOrders.filter(o => o.status === 'PENDING')
  const totalActivePnl = livePositions.reduce((sum, o) => sum + getLivePnl(o, symbolQuotes), 0)

  const TABS = [
    { key: 'ai'        as Tab, label: 'AI',       icon: <BrainCircuit className="w-3.5 h-3.5" /> },
    { key: 'options'   as Tab, label: 'Options',  icon: <Layers className="w-3.5 h-3.5" /> },
    { key: 'positions' as Tab, label: 'Positions', icon: <Briefcase className="w-3.5 h-3.5" />, count: livePositions.length },
    { key: 'orders'    as Tab, label: 'Orders',   icon: <List className="w-3.5 h-3.5" />,     count: pendingOrders.length },
    { key: 'algo'      as Tab, label: 'Algo',     icon: <Bot className="w-3.5 h-3.5" /> },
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
        {livePositions.length > 0 && (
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
      <div className="flex items-center px-2 pt-1 shrink-0 border-b border-gray-800 overflow-x-auto">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-1 px-2 py-1.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap flex-shrink-0 ${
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
          <button onClick={refresh} className="p-1 text-gray-500 hover:text-gray-300"><RefreshCw className="w-3 h-3" /></button>
          {!isSidebar && (
            <button onClick={() => setCollapsed(true)} className="p-1 text-gray-500 hover:text-gray-300"><ChevronDown className="w-4 h-4" /></button>
          )}
        </div>
      </div>

      {/* Content — all tabs stay mounted; CSS controls visibility to preserve state */}
      <div className="flex-1 overflow-hidden min-h-0">

        <div className={`h-full overflow-y-auto ${tab === 'ai' ? '' : 'hidden'}`}>
          <AIPanel onTrade={onTrade} />
        </div>

        <div className={`h-full overflow-y-auto ${tab === 'options' ? '' : 'hidden'}`}>
          <OptionsChain />
        </div>

        <div className={`h-full overflow-y-auto px-3 py-2 ${tab === 'positions' ? '' : 'hidden'}`}>
            {livePositions.length === 0
              ? <p className="text-gray-600 text-xs text-center py-6">No open positions</p>
              : <div className="space-y-2">
                  {livePositions.map(order => {
                    const ltp = getLtp(order, symbolQuotes)
                    const pnl = getLivePnl(order, symbolQuotes)
                    const roe = order.entry_price > 0
                      ? ((pnl / (order.entry_price * order.quantity)) * 100).toFixed(2)
                      : '0.00'
                    return (
                      <div key={order.id} className="bg-gray-800 rounded-lg p-2.5 text-xs">
                        {/* Row 1: symbol + side + PnL */}
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold text-white text-sm truncate">{order.symbol}</span>
                            <span className={`shrink-0 px-1.5 py-0.5 rounded font-semibold ${order.side === 'BUY' ? 'bg-green-900/60 text-green-300' : 'bg-red-900/60 text-red-300'}`}>
                              {order.side === 'BUY' ? 'Long' : 'Short'}
                            </span>
                            <span className={`shrink-0 px-1.5 py-0.5 rounded text-xs ${order.validity === 'CNC' ? 'bg-purple-900/60 text-purple-300' : 'bg-indigo-900/60 text-indigo-300'}`}>
                              {order.validity || 'DAY'}
                            </span>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`font-bold text-sm ${pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                              {pnl >= 0 ? '+' : ''}₹{pnl.toFixed(2)}
                            </div>
                            <div className={`text-xs ${parseFloat(roe) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                              {parseFloat(roe) >= 0 ? '+' : ''}{roe}%
                            </div>
                          </div>
                        </div>
                        {/* Row 2: data */}
                        <div className="grid grid-cols-2 gap-x-2 text-gray-400 mb-1.5">
                          <span>Entry: <span className="text-white">₹{order.entry_price.toLocaleString('en-IN')}</span></span>
                          <span>LTP: <span className="text-white">₹{ltp.toLocaleString('en-IN')}</span></span>
                          <span>Qty: <span className="text-white">{order.quantity}</span></span>
                          <span>TGT: <span className="text-green-400">{order.target_price ? `₹${order.target_price}` : '—'}</span></span>
                        </div>
                        {/* Row 3: buttons */}
                        <div className="flex gap-1.5">
                          <button onClick={() => closeOrder(order.id, ltp)}
                            className="flex-1 py-1 bg-blue-700 hover:bg-blue-600 rounded text-xs font-medium">
                            Close @ ₹{ltp.toLocaleString('en-IN')}
                          </button>
                          <button onClick={() => cancelOrder(order.id)}
                            className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-red-400">
                            Cancel
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
            }
          </div>

        <div className={`h-full overflow-y-auto px-3 py-2 ${tab === 'orders' ? '' : 'hidden'}`}>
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
            {pendingOrders.length > 0
              ? <div className="space-y-2">
                  <p className="text-gray-500 text-xs mb-2">Pending Limit Orders</p>
                  {pendingOrders.map(order => (
                    <div key={order.id} className="bg-gray-800 rounded-lg p-2.5 text-xs border border-yellow-900/40">
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-sm">{order.symbol}</span>
                          <span className={`px-1.5 py-0.5 rounded font-semibold ${order.side === 'BUY' ? 'bg-green-900/60 text-green-300' : 'bg-red-900/60 text-red-300'}`}>
                            {order.side}
                          </span>
                          <span className="bg-yellow-900/60 text-yellow-300 px-1.5 py-0.5 rounded font-semibold">LIMIT</span>
                          <span className={`px-1.5 py-0.5 rounded text-xs ${order.validity === 'CNC' ? 'bg-purple-900/60 text-purple-300' : 'bg-indigo-900/60 text-indigo-300'}`}>
                            {order.validity || 'DAY'}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => {
                            setEditingId(order.id)
                            setEditFields({ entry_price: order.entry_price, target_price: order.target_price ?? 0, sl_price: order.sl_price ?? 0 })
                          }}
                            className="px-2 py-1 bg-gray-700 hover:bg-blue-700 rounded text-xs text-blue-400 hover:text-white">
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button onClick={() => cancelOrder(order.id)}
                            className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-red-400">
                            Cancel
                          </button>
                        </div>
                      </div>

                      {editingId === order.id ? (
                        <div className="bg-gray-900 rounded p-2 mt-1 space-y-1.5">
                          <div className="grid grid-cols-3 gap-1.5">
                            <div>
                              <label className="text-gray-500 text-xs block mb-0.5">Trigger ₹</label>
                              <input type="number" step="0.5"
                                className="w-full bg-gray-700 rounded px-1.5 py-1 text-xs text-yellow-300"
                                value={editFields.entry_price}
                                onChange={e => setEditFields(f => ({ ...f, entry_price: +e.target.value }))} />
                            </div>
                            <div>
                              <label className="text-gray-500 text-xs block mb-0.5">Target ₹</label>
                              <input type="number" step="0.5"
                                className="w-full bg-gray-700 rounded px-1.5 py-1 text-xs text-green-300"
                                value={editFields.target_price}
                                onChange={e => setEditFields(f => ({ ...f, target_price: +e.target.value }))} />
                            </div>
                            <div>
                              <label className="text-gray-500 text-xs block mb-0.5">SL ₹</label>
                              <input type="number" step="0.5"
                                className="w-full bg-gray-700 rounded px-1.5 py-1 text-xs text-red-300"
                                value={editFields.sl_price}
                                onChange={e => setEditFields(f => ({ ...f, sl_price: +e.target.value }))} />
                            </div>
                          </div>
                          <div className="flex gap-1 mt-1">
                            <button onClick={() => {
                              const ltp = symbolQuotes[order.symbol]
                              editOrder(order.id, { ...editFields, current_market_price: ltp })
                              setEditingId(null)
                            }}
                              className="flex-1 py-1 bg-blue-700 hover:bg-blue-600 rounded text-xs font-medium flex items-center justify-center gap-1">
                              <Check className="w-3 h-3" /> Save
                            </button>
                            <button onClick={() => setEditingId(null)}
                              className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-gray-400 flex items-center gap-1">
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {(() => {
                            const ltp = symbolQuotes[order.symbol]
                            const dist = ltp ? Math.abs(ltp - order.entry_price) : null
                            const pct  = dist && ltp ? ((dist / ltp) * 100).toFixed(1) : null
                            const isClose = dist !== null && ltp ? dist / ltp < 0.005 : false
                            return (
                              <div className={`flex items-center justify-between mb-1.5 px-1 py-1 rounded ${isClose ? 'bg-yellow-900/30 border border-yellow-700/40' : 'bg-gray-900/40'}`}>
                                <span className="text-gray-400 text-xs">LTP: <span className="text-white font-semibold">{ltp ? `₹${ltp.toLocaleString('en-IN')}` : '—'}</span></span>
                                {dist !== null && pct && (
                                  <span className={`text-xs ${isClose ? 'text-yellow-400 font-medium' : 'text-gray-500'}`}>
                                    {isClose ? '⚡ Near trigger' : `₹${dist.toFixed(0)} away (${pct}%)`}
                                  </span>
                                )}
                              </div>
                            )
                          })()}
                          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-gray-400">
                            <span>Qty: <span className="text-white">{order.quantity}</span></span>
                            <span>Trigger: <span className="text-yellow-300">₹{order.entry_price.toLocaleString('en-IN')}</span></span>
                            <span>TGT: <span className="text-green-400">{order.target_price ? `₹${order.target_price}` : '—'}</span></span>
                            <span>SL: <span className="text-red-400">{order.sl_price ? `₹${order.sl_price}` : '—'}</span></span>
                          </div>
                          <p className="text-yellow-600 text-xs mt-1.5">
                            {order.side === 'BUY'
                              ? (order.placed_at_price && order.placed_at_price < order.entry_price
                                  ? `Waiting for price to rise to ₹${order.entry_price}`
                                  : `Waiting for price to drop to ₹${order.entry_price}`)
                              : (order.placed_at_price && order.placed_at_price > order.entry_price
                                  ? `Waiting for price to drop to ₹${order.entry_price}`
                                  : `Waiting for price to rise to ₹${order.entry_price}`)
                            }
                            {order.validity !== 'CNC' && ' · Auto-cancels at 3:30 PM'}
                          </p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              : !showTradeForm && (
                <div className="flex flex-col items-center justify-center py-10 gap-2 text-center">
                  <p className="text-gray-500 text-xs">No pending orders</p>
                  <p className="text-gray-700 text-xs">Use AI Analysis or Options to place a trade</p>
                </div>
              )
            }
          </div>

        <div className={`h-full overflow-y-auto ${tab === 'algo' ? '' : 'hidden'}`}>
          <AlgoPanel />
        </div>
      </div>

      {/* PnL footer — always visible at bottom */}
      <div className="shrink-0 px-3 py-2 border-t border-gray-800 bg-gray-900">
        <div className="flex items-center justify-between">
          <div className="text-xs text-gray-500 flex gap-3">
            <span>{livePositions.length} Open</span>
            {pendingOrders.length > 0 && <span>· {pendingOrders.length} Pending</span>}
          </div>
          <div className={`text-sm font-bold ${totalActivePnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            P&L: {totalActivePnl >= 0 ? '+' : ''}₹{totalActivePnl.toFixed(2)}
          </div>
        </div>
      </div>
    </div>
  )
}
