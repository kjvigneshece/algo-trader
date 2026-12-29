import { useCallback } from 'react'
import axios from 'axios'
import { useTraderStore } from '../store'
import { getApi } from '../lib/api'
import toast from 'react-hot-toast'

export function useOrders() {
  const { setOpenOrders, setTodaysOrders, setPnlSummary, setSymbolQuotes } = useTraderStore()

  const refresh = useCallback(async () => {
    try {
      const [open, today, pnl] = await Promise.all([
        axios.get(`${getApi()}/api/trade/orders/open`),
        axios.get(`${getApi()}/api/trade/orders/today`),
        axios.get(`${getApi()}/api/trade/pnl`),
      ])
      setOpenOrders(open.data)
      setTodaysOrders(today.data)
      setPnlSummary(pnl.data)

      const syms: string[] = [...new Set((open.data as any[]).map((o: any) => o.symbol))]
      if (!syms.length) return

      const quoteMap: Record<string, number> = {}
      await Promise.all(syms.map(async (sym) => {
        try {
          const r = await axios.get(`${getApi()}/api/market/quote/${sym}`)
          if (r.data?.ltp) quoteMap[sym] = r.data.ltp
        } catch {}
      }))
      setSymbolQuotes(quoteMap)
    } catch (e) {
      console.error('refresh failed', e)
    }
  }, [setOpenOrders, setTodaysOrders, setPnlSummary, setSymbolQuotes])

  const checkSl = useCallback(async () => {
    const { openOrders, symbolQuotes } = useTraderStore.getState()
    if (!openOrders.length) return

    const syms = [...new Set(openOrders.map((o: any) => o.symbol as string))]
    let triggered = false

    await Promise.allSettled(syms.map(async (sym) => {
      let price = symbolQuotes[sym]
      if (!price) {
        try {
          const r = await axios.get(`${getApi()}/api/market/quote/${sym}`)
          price = r.data?.ltp
        } catch { return }
      }
      if (!price) return
      try {
        const r = await axios.post(
          `${getApi()}/api/trade/check-sl-target?symbol=${encodeURIComponent(sym)}&current_price=${price}`
        )
        if (Array.isArray(r.data) && r.data.length > 0) {
          triggered = true
          r.data.forEach((t: any) => {
            if (t.trigger === 'TARGET_HIT') {
              toast.success(`Target hit: ${t.symbol} closed @ ₹${t.exit_price}`, { duration: 5000 })
            } else if (t.trigger === 'SL_HIT') {
              toast.error(`Stop loss hit: ${t.symbol} closed @ ₹${t.exit_price}`, { duration: 5000 })
            } else if (t.trigger === 'LIMIT_EXECUTED') {
              toast.success(`Limit order active: ${t.symbol} @ ₹${t.entry_price}`, { duration: 5000 })
            } else if (t.trigger === 'DAY_EXPIRED') {
              toast(`Day order expired: ${t.symbol}`, { icon: '⏰', duration: 5000 })
            }
          })
        }
      } catch {}
    }))

    if (triggered) await refresh()
  }, [refresh])

  const placeOrder = useCallback(async (data: {
    symbol: string; instrument_type: string; side: string; quantity: number
    entry_price: number; target_price?: number; sl_price?: number
    order_type?: string; current_price?: number; validity?: string
  }) => {
    try {
      await axios.post(`${getApi()}/api/trade/order`, data)
      const validity = data.validity || 'DAY'
      const label = data.order_type === 'LIMIT' ? `Limit order placed (${validity})` : `${data.side} order placed (${validity})`
      toast.success(`${label} for ${data.symbol}`)
      await refresh()
    } catch (e: any) { toast.error(e?.response?.data?.detail || 'Order failed') }
  }, [refresh])

  const closeOrder = useCallback(async (id: number, exitPrice: number) => {
    try {
      await axios.put(`${getApi()}/api/trade/order/${id}/close`, { exit_price: exitPrice })
      toast.success('Order closed')
      await refresh()
    } catch (e: any) { toast.error('Close failed') }
  }, [refresh])

  const cancelOrder = useCallback(async (id: number) => {
    try {
      await axios.delete(`${getApi()}/api/trade/order/${id}`)
      toast.success('Order cancelled')
      await refresh()
    } catch (e: any) { toast.error('Cancel failed') }
  }, [refresh])

  const editOrder = useCallback(async (
    id: number,
    fields: { entry_price?: number; target_price?: number; sl_price?: number; current_market_price?: number }
  ) => {
    try {
      await axios.patch(`${getApi()}/api/trade/order/${id}`, fields)
      toast.success('Order modified')
      await refresh()
    } catch (e: any) { toast.error(e?.response?.data?.detail || 'Modify failed') }
  }, [refresh])

  return { refresh, checkSl, placeOrder, closeOrder, cancelOrder, editOrder }
}
