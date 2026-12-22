import { useCallback } from 'react'
import axios from 'axios'
import { useTraderStore } from '../store'
import toast from 'react-hot-toast'

const API = import.meta.env.VITE_API_URL || ''

export function useOrders() {
  const { setOpenOrders, setTodaysOrders, setPnlSummary, setSymbolQuotes } = useTraderStore()

  // Fetch order lists + live quotes for every open symbol
  const refresh = useCallback(async () => {
    try {
      const [open, today, pnl] = await Promise.all([
        axios.get(`${API}/api/trade/orders/open`),
        axios.get(`${API}/api/trade/orders/today`),
        axios.get(`${API}/api/trade/pnl`),
      ])
      setOpenOrders(open.data)
      setTodaysOrders(today.data)
      setPnlSummary(pnl.data)

      const syms: string[] = [...new Set((open.data as any[]).map((o: any) => o.symbol))]
      if (!syms.length) return

      const quoteMap: Record<string, number> = {}
      await Promise.all(syms.map(async (sym) => {
        try {
          const r = await axios.get(`${API}/api/market/quote/${sym}`)
          if (r.data?.ltp) quoteMap[sym] = r.data.ltp
        } catch {}
      }))
      setSymbolQuotes(quoteMap)
    } catch (e) {
      console.error('refresh failed', e)
    }
  }, [setOpenOrders, setTodaysOrders, setPnlSummary, setSymbolQuotes])

  // Check SL/target for all open positions using latest cached quotes.
  // Runs separately from refresh so a failure here never breaks positions display.
  const checkSl = useCallback(async () => {
    const { openOrders, symbolQuotes } = useTraderStore.getState()
    if (!openOrders.length) return

    const syms = [...new Set(openOrders.map((o: any) => o.symbol as string))]
    let triggered = false

    await Promise.allSettled(syms.map(async (sym) => {
      let price = symbolQuotes[sym]
      // If no cached price, fetch fresh
      if (!price) {
        try {
          const r = await axios.get(`${API}/api/market/quote/${sym}`)
          price = r.data?.ltp
        } catch { return }
      }
      if (!price) return
      try {
        const r = await axios.post(
          `${API}/api/trade/check-sl-target?symbol=${encodeURIComponent(sym)}&current_price=${price}`
        )
        if (Array.isArray(r.data) && r.data.length > 0) {
          triggered = true
          r.data.forEach((t: any) => {
            const label = t.trigger === 'TARGET_HIT' ? 'Target hit' : 'Stop loss hit'
            toast.success(`${label}: ${t.symbol} closed @ ₹${t.exit_price}`, { duration: 5000 })
          })
        }
      } catch {}
    }))

    if (triggered) await refresh()
  }, [refresh])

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

  return { refresh, checkSl, placeOrder, closeOrder, cancelOrder }
}
