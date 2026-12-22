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

    const openOrders = open.data as any[]
    const syms: string[] = [...new Set(openOrders.map((o: any) => o.symbol))]
    if (!syms.length) return

    const quoteMap: Record<string, number> = {}
    let slTriggered = false

    await Promise.all(syms.map(async (sym) => {
      try {
        const r = await axios.get(`${API}/api/market/quote/${sym}`)
        if (r.data?.ltp) {
          quoteMap[sym] = r.data.ltp
          // Check if any SL or target was hit for this symbol
          const slR = await axios.post(
            `${API}/api/trade/check-sl-target?symbol=${encodeURIComponent(sym)}&current_price=${r.data.ltp}`
          )
          if (Array.isArray(slR.data) && slR.data.length > 0) {
            slTriggered = true
            slR.data.forEach((t: any) => {
              const label = t.trigger === 'TARGET_HIT' ? '🎯 Target hit' : '🛑 Stop loss hit'
              toast.success(`${label}: ${t.symbol} closed @ ₹${t.exit_price}`)
            })
          }
        }
      } catch {}
    }))

    setSymbolQuotes(quoteMap)

    // If any orders were auto-closed, reload the order lists
    if (slTriggered) {
      const [open2, today2, pnl2] = await Promise.all([
        axios.get(`${API}/api/trade/orders/open`),
        axios.get(`${API}/api/trade/orders/today`),
        axios.get(`${API}/api/trade/pnl`),
      ])
      setOpenOrders(open2.data)
      setTodaysOrders(today2.data)
      setPnlSummary(pnl2.data)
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
