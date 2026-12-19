import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { useTraderStore } from '../store'
import type { Candle } from '../types'

const API = import.meta.env.VITE_API_URL || ''

export function useMarketData() {
  const { selectedSymbol, selectedInterval, setAnalysis, setQuote } = useTraderStore()
  const [candles, setCandles] = useState<Candle[]>([])
  const [loading, setLoading] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    if (!selectedSymbol) return
    setLoading(true)
    axios.get(`${API}/api/market/ohlcv/${selectedSymbol}?interval=${selectedInterval}`)
      .then(r => setCandles(r.data.candles || []))
      .catch(console.error)
      .finally(() => setLoading(false))
    axios.get(`${API}/api/analysis/${selectedSymbol}?interval=${selectedInterval}`)
      .then(r => setAnalysis(r.data))
      .catch(console.error)
    const wsBase = API.replace('https://', 'wss://').replace('http://', 'ws://')
    if (wsRef.current) wsRef.current.close()
    const ws = new WebSocket(`${wsBase}/ws/quote/${selectedSymbol}`)
    ws.onmessage = (e) => setQuote(JSON.parse(e.data))
    wsRef.current = ws
    return () => { ws.close() }
  }, [selectedSymbol, selectedInterval])

  return { candles, loading }
}
