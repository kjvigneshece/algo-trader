import { useCallback } from 'react'
import axios from 'axios'
import { useTraderStore } from '../store'
import toast from 'react-hot-toast'

const API = import.meta.env.VITE_API_URL || ''

export function useOrders() {
  const { setOpenOrders, setTodaysOrders, setPnlSummary, setSymbolQuotes } = useTraderStore()

  const refresh = useCallback(async () => {
    const [open, today, pnl] = await Promise.all([
      axios.get(`${API}/api/trade/orders/open`),
      axios.get(`${API}/api/trade/orders/today`),
      axios.get(`${API}/api/trade/pnl`),
    ])
    setOpenOrders(open.data)
    setTodaysOrders(today.data)
    setPnlSummary(pnl.data)

    // Fetch live quotes for every unique symbol in open orders
    const syms: string[] = [...new Set((open.data as any[]).map((o: any) => o.symbol))]
    if (syms.length) {
      const quoteMap: Record<string, number> = {}
      await Promise.all(syms.map(async (sym) => {
        try {
          const r = await axios.get(`${API}/api/market/quote/${sym}`)
          if (r.data?.ltp) quoteMap[sym] = r.data.ltp
        } catch {}
      }))
      setSymbolQuotes(quoteMap)
    }
  }, [setOpenOrders, setTodaysOrders, setPnlSummary, setSymbolQuotes])

  const placeOrder = useCallback(async (data: {
    symbol: string; instrument_type: string; side: string; quantity: number
    entry_price: number; target_price?: number; sl_price?: number
  }) => {
    try {
      await axios.post(`${API}/api/trade/order`, data)
      toast.success(`${data.side} order placed for ${data.symbol}`)
      await refresh()
    } catch (e: any) { toast.error(e?.response?.data?.detail || 'Order failed') }
  }, [refresh])

  const closeOrder = useCallback(async (id: number, exitPrice: number) => {
    try {
      await axios.put(`${API}/api/trade/order/${id}/close`, { exit_price: exitPrice })
      toast.success('Order closed')
      await refresh()
    } catch (e: any) { toast.error('Close failed') }
  }, [refresh])

  const cancelOrder = useCallback(async (id: number) => {
    try {
      await axios.delete(`${API}/api/trade/order/${id}`)
      toast.success('Order cancelled')
      await refresh()
    } catch (e: any) { toast.error('Cancel failed') }
  }, [refresh])

  return { refresh, placeOrder, closeOrder, cancelOrder }
}
