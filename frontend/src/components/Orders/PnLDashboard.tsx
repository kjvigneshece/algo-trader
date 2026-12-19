import { useEffect } from 'react'
import { useTraderStore } from '../../store'
import { useOrders } from '../../hooks/useOrders'

export default function PnLDashboard() {
  const { pnlSummary, todaysOrders } = useTraderStore()
  const { refresh } = useOrders()
  useEffect(() => { refresh() }, [])
  const pnl = pnlSummary?.realized_pnl || 0
  const pnlColor = pnl >= 0 ? 'text-green-400' : 'text-red-400'
  return (
    <div className="bg-gray-900 rounded-xl p-4 h-full overflow-y-auto">
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">Today's PnL</h2>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <div className="bg-gray-800 rounded-lg p-3 col-span-2">
          <div className="text-xs text-gray-500 mb-1">Realized PnL</div>
          <div className={`text-2xl font-bold ${pnlColor}`}>{pnl >= 0 ? '+' : ''}&#8377;{pnl.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-3"><div className="text-xs text-gray-500">Trades</div><div className="text-lg font-bold text-white">{pnlSummary?.total_trades || 0}</div></div>
        <div className="bg-gray-800 rounded-lg p-3"><div className="text-xs text-gray-500">Win Rate</div>
          <div className="text-lg font-bold text-white">{pnlSummary?.total_trades ? Math.round((pnlSummary.winning_trades/pnlSummary.total_trades)*100) : 0}%</div></div>
        <div className="bg-green-900/40 rounded-lg p-3"><div className="text-xs text-green-500">Winners</div><div className="text-lg font-bold text-green-400">{pnlSummary?.winning_trades || 0}</div></div>
        <div className="bg-red-900/40 rounded-lg p-3"><div className="text-xs text-red-500">Losers</div><div className="text-lg font-bold text-red-400">{pnlSummary?.losing_trades || 0}</div></div>
      </div>
      <h3 className="text-xs text-gray-500 uppercase tracking-wide mb-2">Trade History</h3>
      <div className="space-y-1.5">
        {todaysOrders.filter(o => o.status === 'COMPLETE').map(order => (
          <div key={order.id} className="bg-gray-800 rounded-lg px-3 py-2 text-xs flex justify-between items-center">
            <div><span className="font-medium text-white">{order.symbol}</span><span className="text-gray-500 ml-1">{order.side} {order.instrument_type}</span></div>
            <span className={`font-bold ${(order.pnl||0) >= 0 ? 'text-green-400' : 'text-red-400'}`}>{(order.pnl||0) >= 0 ? '+' : ''}&#8377;{(order.pnl||0).toFixed(2)}</span>
          </div>
        ))}
        {todaysOrders.filter(o => o.status === 'COMPLETE').length === 0 && <p className="text-gray-600 text-center py-3">No completed trades today</p>}
      </div>
    </div>
  )
}
