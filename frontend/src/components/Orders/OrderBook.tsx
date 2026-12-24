import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useOrders } from '../../hooks/useOrders'
import { useTraderStore } from '../../store'

function TradeForm({ symbol, instrumentType, defaultDir, defaultEntry, defaultTarget, defaultSl, onClose }: any) {
  const { placeOrder } = useOrders()
  const { symbolQuotes } = useTraderStore()
  const marketPrice = symbolQuotes[symbol] || defaultEntry || 0
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>('MARKET')
  const [validity, setValidity] = useState<'DAY' | 'CNC'>('DAY')
  const [form, setForm] = useState({
    side: defaultDir === 'PE' ? 'SELL' : 'BUY', quantity: 1,
    entry_price: defaultEntry || marketPrice || 0, target_price: defaultTarget || 0, sl_price: defaultSl || 0,
  })

  useEffect(() => {
    if (orderType === 'MARKET') setForm(f => ({ ...f, entry_price: marketPrice }))
  }, [orderType, marketPrice])

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold text-sm">New Paper Trade — {symbol}</h3>
        <button onClick={onClose}><X className="w-4 h-4 text-gray-400" /></button>
      </div>

      {/* Order type row */}
      <div className="flex gap-1 mb-2">
        <button onClick={() => setOrderType('MARKET')}
          className={`flex-1 py-1 rounded text-xs font-semibold transition-colors ${orderType === 'MARKET' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-400 hover:text-white'}`}>
          MARKET
        </button>
        <button onClick={() => setOrderType('LIMIT')}
          className={`flex-1 py-1 rounded text-xs font-semibold transition-colors ${orderType === 'LIMIT' ? 'bg-yellow-600 text-white' : 'bg-gray-700 text-gray-400 hover:text-white'}`}>
          LIMIT
        </button>
      </div>

      {/* Validity row */}
      <div className="flex gap-1 mb-3">
        <button onClick={() => setValidity('DAY')}
          className={`flex-1 py-1 rounded text-xs font-semibold transition-colors ${validity === 'DAY' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-400 hover:text-white'}`}>
          DAY
        </button>
        <button onClick={() => setValidity('CNC')}
          className={`flex-1 py-1 rounded text-xs font-semibold transition-colors ${validity === 'CNC' ? 'bg-purple-600 text-white' : 'bg-gray-700 text-gray-400 hover:text-white'}`}>
          CNC / Carry
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-3 -mt-1">
        {validity === 'DAY' ? '⏰ Auto-expires at 3:30 PM if not triggered' : '♾ Stays active until manually closed'}
      </p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><label className="text-gray-500 mb-1 block">Side</label>
          <select className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.side} onChange={e => setForm(f => ({...f, side: e.target.value}))}>
            <option value="BUY">BUY (CE)</option><option value="SELL">SELL (PE)</option>
          </select></div>
        <div><label className="text-gray-500 mb-1 block">Qty</label>
          <input type="number" className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.quantity} onChange={e => setForm(f => ({...f, quantity: +e.target.value}))} min={1} /></div>
        <div>
          <label className="text-gray-500 mb-1 block">
            Entry {orderType === 'MARKET' && <span className="text-blue-400 ml-1">(Market)</span>}
          </label>
          <input type="number" step="0.5"
            className={`w-full bg-gray-700 rounded p-1.5 ${orderType === 'MARKET' ? 'text-gray-400 cursor-not-allowed' : 'text-white'}`}
            value={form.entry_price}
            onChange={e => { if (orderType === 'LIMIT') setForm(f => ({...f, entry_price: +e.target.value})) }}
            readOnly={orderType === 'MARKET'}
          />
        </div>
        <div><label className="text-gray-500 mb-1 block">Target</label>
          <input type="number" step="0.5" className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.target_price} onChange={e => setForm(f => ({...f, target_price: +e.target.value}))} /></div>
        <div><label className="text-gray-500 mb-1 block">Stop Loss</label>
          <input type="number" step="0.5" className="w-full bg-gray-700 rounded p-1.5 text-white" value={form.sl_price} onChange={e => setForm(f => ({...f, sl_price: +e.target.value}))} /></div>
      </div>
      {orderType === 'LIMIT' && (
        <p className="text-xs text-yellow-400 mt-2">
          Order executes when price {form.side === 'BUY' ? 'drops to' : 'rises to'} ₹{form.entry_price}
        </p>
      )}
      <button onClick={() => {
        placeOrder({ symbol, instrument_type: instrumentType, ...form, order_type: orderType, current_price: marketPrice, validity })
        onClose()
      }}
        className={`mt-3 w-full py-2 rounded-lg text-sm font-semibold transition-colors ${orderType === 'LIMIT' ? 'bg-yellow-600 hover:bg-yellow-500' : 'bg-blue-600 hover:bg-blue-500'}`}>
        Place {orderType === 'LIMIT' ? 'Limit' : 'Market'} Order
      </button>
    </div>
  )
}

interface Props { showForm?: boolean; defaultDir?: 'CE'|'PE'; defaultEntry?: number; defaultTarget?: number; defaultSl?: number; onFormClose?: () => void }

export default function OrderBook({ showForm, defaultDir, defaultEntry, defaultTarget, defaultSl, onFormClose }: Props) {
  const { selectedSymbol, selectedInstrumentType } = useTraderStore()
  const { refresh } = useOrders()
  useEffect(() => { refresh() }, [])
  return (
    <div className="bg-gray-900 rounded-xl p-3 h-full overflow-y-auto">
      {showForm && (
        <div className="mb-3">
          <TradeForm symbol={selectedSymbol} instrumentType={selectedInstrumentType}
            defaultDir={defaultDir} defaultEntry={defaultEntry} defaultTarget={defaultTarget}
            defaultSl={defaultSl} onClose={onFormClose || (() => {})} />
        </div>
      )}
      {!showForm && (
        <p className="text-gray-600 text-xs text-center py-2">
          Click "Trade CE/PE" in AI Analysis to open a trade
        </p>
      )}
    </div>
  )
}
