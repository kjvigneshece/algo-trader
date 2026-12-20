import { useEffect } from 'react'
import { useTraderStore } from '../store'
import { useOrders } from '../hooks/useOrders'
import BacktestPanel from '../components/Backtest/BacktestPanel'

export default function Reports() {
  const { todaysOrders, pnlSummary } = useTraderStore()
  const { refresh } = useOrders()
  useEffect(() => { refresh() }, [])
  const pnl = pnlSummary?.realized_pnl || 0
  return (
    <div className="h-full overflow-y-auto bg-gray-950 p-4 md:p-6">
      <h1 className="text-2xl font-bold text-white mb-6">Reports & Backtest</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { l: "Today's PnL", v: `${pnl>=0?'+':''}&#8377;${pnl.toFixed(2)}`, c: pnl>=0?'text-green-400':'text-red-400' },
          { l: "Total Trades", v: String(pnlSummary?.total_trades || 0), c: 'text-white' },
          { l: "Win Rate", v: pnlSummary?.total_trades ? Math.round((pnlSummary.winning_trades/pnlSummary.total_trades)*100)+'%' : '0%', c: 'text-white' },
          { l: "Open Positions", v: String(pnlSummary?.open_positions || 0), c: 'text-blue-400' },
        ].map(item => (
          <div key={item.l} className="bg-gray-900 rounded-xl p-4">
            <div className="text-xs text-gray-500 mb-1">{item.l}</div>
            <div className={`text-2xl font-bold ${item.c}`} dangerouslySetInnerHTML={{ __html: item.v }} />
          </div>
        ))}
      </div>
      <div className="bg-gray-900 rounded-xl p-4 mb-6">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">Today's Trades</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead><tr className="text-gray-500 text-xs border-b border-gray-800">
              {['Symbol','Type','Side','Qty','Entry','Exit','Target','SL','PnL','Status','Time'].map(h => <th key={h} className="pb-2 pr-4 whitespace-nowrap">{h}</th>)}
            </tr></thead>
            <tbody>
              {todaysOrders.map(o => (
                <tr key={o.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="py-2 pr-4 font-medium text-white">{o.symbol}</td>
                  <td className="py-2 pr-4 text-gray-400">{o.instrument_type}</td>
                  <td className={`py-2 pr-4 font-medium ${o.side==='BUY'?'text-green-400':'text-red-400'}`}>{o.side}</td>
                  <td className="py-2 pr-4 text-gray-300">{o.quantity}</td>
                  <td className="py-2 pr-4 text-gray-300">&#8377;{o.entry_price}</td>
                  <td className="py-2 pr-4 text-gray-300">{o.exit_price ? `&#8377;${o.exit_price}` : '-'}</td>
                  <td className="py-2 pr-4 text-green-400">{o.target_price ? `&#8377;${o.target_price}` : '-'}</td>
                  <td className="py-2 pr-4 text-red-400">{o.sl_price ? `&#8377;${o.sl_price}` : '-'}</td>
                  <td className={`py-2 pr-4 font-bold ${(o.pnl||0)>=0?'text-green-400':'text-red-400'}`}>{o.pnl!=null ? `${o.pnl>=0?'+':''}&#8377;${o.pnl.toFixed(2)}` : '-'}</td>
                  <td className="py-2 pr-4"><span className={`px-1.5 py-0.5 rounded text-xs ${o.status==='OPEN'?'bg-blue-900 text-blue-300':o.status==='COMPLETE'?'bg-green-900 text-green-300':'bg-gray-700 text-gray-400'}`}>{o.status}</span></td>
                  <td className="py-2 text-gray-500 text-xs whitespace-nowrap">{o.created_at ? new Date(o.created_at).toLocaleTimeString('en-IN') : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {todaysOrders.length === 0 && <p className="text-center text-gray-600 py-6">No trades today</p>}
        </div>
      </div>
      <BacktestPanel />
    </div>
  )
}
