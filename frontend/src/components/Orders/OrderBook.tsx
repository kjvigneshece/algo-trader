import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useOrders } from '../../hooks/useOrders'
import { useTraderStore } from '../../store'
import type { Order } from '../../types'

function TradeForm({ symbol, instrumentType, defaultDir, defaultEntry, defaultTarget, defaultSl, onClose }: any) {
  const { placeOrder } = useOrders()
  const [form, setForm] = useState({
    side: defaultDir === 'PE' ? 'SELL' : 'BUY', quantity: 1,
    entry_price: defaultEntry || 0, target_price: defaultTarget || 0, sl_price: defaultSl || 0,
  })
  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold text-sm">New Paper Trade — {symbol}</h3>
        <button onClick={onClose}><X className="w-4 h-4 text-gray-400" /></button>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><label className="text-gray-500 mb-1 block">Side</label>
          <select className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.side} onChange={e => setForm(f => ({...f, side: e.target.value}))}>
            <option value="BUY">BUY (CE)</option><option value="SELL">SELL (PE)</option>
          </select></div>
        <div><label className="text-gray-500 mb-1 block">Qty</label>
          <input type="number" className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.quantity} onChange={e => setForm(f => ({...f, quantity: +e.target.value}))} min={1} /></div>
        <div><label className="text-gray-500 mb-1 block">Entry Price</label>
          <input type="number" step="0.5" className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.entry_price} onChange={e => setForm(f => ({...f, entry_price: +e.target.value}))} /></div>
        <div><label className="text-gray-500 mb-1 block">Target</label>
          <input type="number" step="0.5" className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.target_price} onChange={e => setForm(f => ({...f, target_price: +e.target.value}))} /></div>
        <div><label className="text-gray-500 mb-1 block">Stop Loss</label>
          <input type="number" step="0.5" className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.sl_price} onChange={e => setForm(f => ({...f, sl_price: +e.target.value}))} /></div>
      </div>
      <button onClick={() => { placeOrder({ symbol, instrument_type: instrumentType, ...form }); onClose() }}
        className="mt-3 w-full py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm font-semibold transition-colors">
        Place Paper Order
      </button>
    </div>
  )
}

interface Props { showForm?: boolean; defaultDir?: 'CE'|'PE'; defaultEntry?: number; defaultTarget?: number; defaultSl?: number; onFormClose?: () => void }

export default function OrderBook({ showForm, defaultDir, defaultEntry, defaultTarget, defaultSl, onFormClose }: Props) {
  const { openOrders, selectedSymbol, selectedInstrumentType, quote } = useTraderStore()
  const { refresh, closeOrder, cancelOrder } = useOrders()
  useEffect(() => { refresh() }, [])
  const getLivePnl = (o: Order) => {
    if (!quote || o.status !== 'OPEN') return o.pnl
    const diff = o.side === 'BUY' ? quote.ltp - o.entry_price : o.entry_price - quote.ltp
    return Math.round(diff * o.quantity * 100) / 100
  }
  return (
    <div className="bg-gray-900 rounded-xl p-4 h-full overflow-y-auto">
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide">Open Positions</h2>
        <button onClick={refresh} className="text-xs text-blue-400 hover:text-blue-300">Refresh</button>
      </div>
      {showForm && <div className="mb-4"><TradeForm symbol={selectedSymbol} instrumentType={selectedInstrumentType}
        defaultDir={defaultDir} defaultEntry={defaultEntry} defaultTarget={defaultTarget} defaultSl={defaultSl} onClose={onFormClose || (() => {})} /></div>}
      {openOrders.length === 0 ? <p className="text-gray-600 text-sm text-center py-4">No open positions</p> : (
        <div className="space-y-2">
          {openOrders.map(order => {
            const lp = getLivePnl(order) || 0
            return (
              <div key={order.id} className="bg-gray-800 rounded-lg p-3 text-xs">
                <div className="flex justify-between items-start mb-1">
                  <div>
                    <span className="font-bold text-white">{order.symbol}</span>
                    <span className={`ml-2 px-1.5 py-0.5 rounded text-xs ${order.side==='BUY'?'bg-green-900 text-green-300':'bg-red-900 text-red-300'}`}>{order.side}</span>
                    <span className="ml-1 text-gray-500">{order.instrument_type}</span>
                  </div>
                  <span className={`font-bold text-sm ${lp >= 0 ? 'text-green-400' : 'text-red-400'}`}>{lp >= 0 ? '+' : ''}&#8377;{lp.toFixed(2)}</span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-gray-400 mb-2">
                  <span>Entry: &#8377;{order.entry_price}</span>
                  <span className="text-green-400">TGT: &#8377;{order.target_price || '-'}</span>
                  <span className="text-red-400">SL: &#8377;{order.sl_price || '-'}</span>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => closeOrder(order.id, quote?.ltp || order.entry_price)}
                    className="flex-1 py-1 bg-blue-700 hover:bg-blue-600 rounded text-xs">Close at LTP</button>
                  <button onClick={() => cancelOrder(order.id)} className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-red-400">Cancel</button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
