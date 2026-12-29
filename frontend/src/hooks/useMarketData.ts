import { useEffect, useRef, useState, useCallback } from 'react'
import axios from 'axios'
import { useTraderStore } from '../store'
import type { Candle } from '../types'

const API = import.meta.env.VITE_API_URL || ''
const CANDLE_REFRESH_MS = 30000   // chart refreshes every 30s
const ANALYSIS_REFRESH_MS = 60000 // AI analysis every 60s

export function useMarketData() {
  const { selectedSymbol, selectedInterval, setAnalysis, setQuote } = useTraderStore()
  const [candles, setCandles] = useState<Candle[]>([])
  const [source, setSource] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const wsRef = useRef<WebSocket | null>(null)

  const fetchCandles = useCallback(async (sym: string, interval: string) => {
    try {
      const r = await axios.get(`${API}/api/market/ohlcv/${sym}?interval=${interval}`)
      setCandles(r.data.candles || [])
      setSource(r.data.source || '')
      setLastUpdated(new Date())
    } catch (e) { console.error(e) }
  }, [])

  const fetchAnalysis = useCallback(async (sym: string, interval: string) => {
    try {
      const mode = useTraderStore.getState().analysisMode
      const r = await axios.get(`${API}/api/analysis/${sym}?interval=${interval}&mode=${mode}`)
      setAnalysis(r.data)
    } catch (e) { console.error(e) }
  }, [setAnalysis])

  useEffect(() => {
    if (!selectedSymbol) return

    setLoading(true)
    Promise.all([
      fetchCandles(selectedSymbol, selectedInterval),
      fetchAnalysis(selectedSymbol, selectedInterval),
    ]).finally(() => setLoading(false))

    // Refresh candles every 10 seconds
    const candleTimer = setInterval(
      () => fetchCandles(selectedSymbol, selectedInterval),
      CANDLE_REFRESH_MS
    )

    // Refresh AI analysis every 60 seconds
    const analysisTimer = setInterval(
      () => fetchAnalysis(selectedSymbol, selectedInterval),
      ANALYSIS_REFRESH_MS
    )

    // WebSocket for live quote every 5 seconds
    if (wsRef.current) wsRef.current.close()
    const wsBase = API.replace('https://', 'wss://').replace('http://', 'ws://')
    const ws = new WebSocket(`${wsBase}/ws/quote/${selectedSymbol}`)
    ws.onmessage = (e) => { setQuote(JSON.parse(e.data)); setLastUpdated(new Date()) }
    wsRef.current = ws

    return () => {
      clearInterval(candleTimer)
      clearInterval(analysisTimer)
      ws.close()
    }
  }, [selectedSymbol, selectedInterval])

  return { candles, source, loading, lastUpdated }
}
