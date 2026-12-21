import { useEffect, useRef, useState, useMemo } from 'react'
import { createChart, ColorType, CrosshairMode, LineStyle } from 'lightweight-charts'
import { Maximize2, Minimize2 } from 'lucide-react'
import type { Candle, Indicators, Order } from '../../types'

interface Props {
  candles: Candle[]
  indicators: Indicators | null
  symbol: string
  interval: string
  orders?: Order[]
}

const INTRADAY = new Set(['1m', '5m', '15m', '30m'])

// Opening Range: first 15 min of NSE session (9:15–9:30 AM IST = 03:45–04:00 UTC)
function getOrb(candles: Candle[], interval: string) {
  if (!INTRADAY.has(interval)) return null
  const istNow = new Date(Date.now() + 330 * 60_000)
  const orbStart = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate(), 3, 45, 0) / 1000
  const orbEnd = orbStart + 15 * 60
  const slice = candles.filter(c => c.time >= orbStart && c.time <= orbEnd)
  if (!slice.length) return null
  return {
    high: Math.max(...slice.map(c => c.high)),
    low:  Math.min(...slice.map(c => c.low)),
  }
}

export default function LiveChart({ candles, indicators, symbol, interval, orders }: Props) {
  const containerRef    = useRef<HTMLDivElement>(null)
  const chartRef        = useRef<any>(null)
  const candleSeriesRef = useRef<any>(null)
  const volSeriesRef    = useRef<any>(null)
  const priceLineRefs   = useRef<any[]>([])
  const orbLineRefs     = useRef<any[]>([])
  // Indicator series — created once, updated each time
  const bbURef   = useRef<any>(null)
  const bbMRef   = useRef<any>(null)
  const bbLRef   = useRef<any>(null)
  const ema20Ref = useRef<any>(null)
  const ema50Ref = useRef<any>(null)
  const vwapRef  = useRef<any>(null)
  const [fullscreen, setFullscreen] = useState(false)

  const sorted = useMemo(() => [...candles].sort((a, b) => a.time - b.time), [candles])
  const orb    = useMemo(() => getOrb(sorted, interval), [sorted, interval])

  // ── Create chart once ────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return
    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0a0e1a' },
        textColor: '#94a3b8',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1e293b' },
        horzLines: { visible: false },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: '#334155',
        scaleMargins: { top: 0.08, bottom: 0.12 },
        textColor: '#cbd5e1',
      },
      timeScale: {
        borderColor: '#2d3a4f',
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 10,
        minBarSpacing: 2,
      },
    })
    chartRef.current = chart

    const candleSeries = chart.addCandlestickSeries({
      upColor:        '#26a69a',
      downColor:      '#ef5350',
      borderUpColor:  '#26a69a',
      borderDownColor:'#ef5350',
      wickUpColor:    '#26a69a',
      wickDownColor:  '#ef5350',
      priceLineVisible: false,
    })
    candleSeriesRef.current = candleSeries

    const volSeries = chart.addHistogramSeries({
      color: '#334155',
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
    })
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } })
    volSeriesRef.current = volSeries

    return () => { chart.remove() }
  }, [])

  // Reset view when symbol changes
  useEffect(() => {
    chartRef.current?.timeScale().fitContent()
  }, [symbol])

  // ── Candles + indicators + ORB lines ────────────────────────────────────
  useEffect(() => {
    if (!candleSeriesRef.current || sorted.length === 0) return

    candleSeriesRef.current.setData(
      sorted.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }))
    )
    if (volSeriesRef.current)
      volSeriesRef.current.setData(
        sorted.map(c => ({
          time:  c.time,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(38,166,154,0.35)' : 'rgba(239,83,80,0.35)',
        }))
      )

    if (indicators && chartRef.current) {
      if (indicators.bb_series?.length) {
        if (!bbURef.current) {
          bbURef.current = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.55)', lineWidth: 1, priceLineVisible: false })
          bbMRef.current = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.3)',  lineWidth: 1, lineStyle: 2, priceLineVisible: false })
          bbLRef.current = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.55)', lineWidth: 1, priceLineVisible: false })
        }
        bbURef.current.setData(indicators.bb_series.map((x: any) => ({ time: x.time, value: x.bb_upper })))
        bbMRef.current.setData(indicators.bb_series.map((x: any) => ({ time: x.time, value: x.bb_mid })))
        bbLRef.current.setData(indicators.bb_series.map((x: any) => ({ time: x.time, value: x.bb_lower })))
      }
      if (indicators.ema20_series?.length) {
        if (!ema20Ref.current)
          ema20Ref.current = chartRef.current.addLineSeries({ color: '#f59e0b', lineWidth: 1, priceLineVisible: false })
        ema20Ref.current.setData(indicators.ema20_series.map((x: any) => ({ time: x.time, value: x.ema20 })))
      }
      if (indicators.ema50_series?.length) {
        if (!ema50Ref.current)
          ema50Ref.current = chartRef.current.addLineSeries({ color: '#3b82f6', lineWidth: 1, priceLineVisible: false })
        ema50Ref.current.setData(indicators.ema50_series.map((x: any) => ({ time: x.time, value: x.ema50 })))
      }
      if (indicators.vwap_series?.length) {
        if (!vwapRef.current)
          vwapRef.current = chartRef.current.addLineSeries({ color: '#a78bfa', lineWidth: 1, lineStyle: 1, priceLineVisible: false })
        vwapRef.current.setData(indicators.vwap_series.map((x: any) => ({ time: x.time, value: x.vwap })))
      }
    }

    // Opening Range lines
    orbLineRefs.current.forEach(pl => { try { candleSeriesRef.current.removePriceLine(pl) } catch {} })
    orbLineRefs.current = []
    if (orb) {
      orbLineRefs.current.push(
        candleSeriesRef.current.createPriceLine({
          price: orb.high, color: '#fbbf24', lineWidth: 1,
          lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: 'ORB High',
        }),
        candleSeriesRef.current.createPriceLine({
          price: orb.low, color: '#fb923c', lineWidth: 1,
          lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: 'ORB Low',
        })
      )
    }

    chartRef.current?.timeScale().fitContent()
  }, [sorted, indicators, orb])

  // ── Trade price lines (entry / target / SL / exit) ───────────────────────
  useEffect(() => {
    if (!candleSeriesRef.current) return
    priceLineRefs.current.forEach(pl => { try { candleSeriesRef.current.removePriceLine(pl) } catch {} })
    priceLineRefs.current = []
    if (!orders?.length) return
    const lines: any[] = []
    for (const order of orders) {
      const isOpen = order.status === 'OPEN'
      lines.push(candleSeriesRef.current.createPriceLine({
        price: order.entry_price,
        color: isOpen ? '#22c55e' : '#64748b',
        lineWidth: isOpen ? 2 : 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: false,
        title: `${order.side} Entry`,
      }))
      if (isOpen) {
        if (order.target_price) lines.push(candleSeriesRef.current.createPriceLine({ price: order.target_price, color: '#4ade80', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: 'Target' }))
        if (order.sl_price)     lines.push(candleSeriesRef.current.createPriceLine({ price: order.sl_price,     color: '#f87171', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: 'SL' }))
      } else if (order.exit_price) {
        lines.push(candleSeriesRef.current.createPriceLine({ price: order.exit_price, color: '#60a5fa', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: 'Exit' }))
      }
    }
    priceLineRefs.current = lines
  }, [orders])

  // ── Buy / sell / exit arrow markers ─────────────────────────────────────
  useEffect(() => {
    if (!candleSeriesRef.current || !sorted.length) return
    const markers: any[] = []
    for (const order of (orders || [])) {
      const entryTs = order.created_at ? new Date(order.created_at).getTime() / 1000 : null
      if (entryTs !== null) {
        const n = sorted.reduce((b, c) => Math.abs(c.time - entryTs) < Math.abs(b.time - entryTs) ? c : b)
        markers.push({
          time: n.time,
          position: order.side === 'BUY' ? 'belowBar' : 'aboveBar',
          shape:    order.side === 'BUY' ? 'arrowUp'  : 'arrowDown',
          color:    order.side === 'BUY' ? '#22c55e'  : '#ef4444',
          text:     order.side === 'BUY' ? 'B'        : 'S',
          size: 1,
        })
      }
      if (order.closed_at && order.exit_price != null) {
        const exitTs = new Date(order.closed_at).getTime() / 1000
        const n = sorted.reduce((b, c) => Math.abs(c.time - exitTs) < Math.abs(b.time - exitTs) ? c : b)
        markers.push({
          time: n.time,
          position: order.side === 'BUY' ? 'aboveBar' : 'belowBar',
          shape: 'circle', color: '#60a5fa', text: 'X', size: 1,
        })
      }
    }
    markers.sort((a, b) => (a.time as number) - (b.time as number))
    candleSeriesRef.current.setMarkers(markers)
  }, [orders, sorted])

  // ── Escape key exits fullscreen ──────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape' && fullscreen) setFullscreen(false) }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [fullscreen])

  return (
    <div className={`bg-gray-950 overflow-hidden flex flex-col ${
      fullscreen ? 'fixed inset-0 z-50' : 'rounded-xl h-full'
    }`}>
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-900 border-b border-gray-800 shrink-0">
        <span className="font-bold text-white text-sm">{symbol}</span>
        <span className="text-xs text-gray-500 mr-1">{interval}</span>
        <div className="flex gap-2 text-xs items-center flex-wrap">
          <span className="text-yellow-400">EMA20</span>
          <span className="text-blue-400">EMA50</span>
          <span className="text-indigo-400">BB</span>
          <span className="text-purple-400">VWAP</span>
          {orb && (
            <>
              <span className="text-amber-400">ORB-H</span>
              <span className="text-orange-400">ORB-L</span>
            </>
          )}
          {orders?.some(o => o.status === 'OPEN') && (
            <>
              <span className="text-green-400">Entry/Tgt</span>
              <span className="text-red-400">SL</span>
            </>
          )}
        </div>
        <button
          onClick={() => setFullscreen(f => !f)}
          className="ml-auto p-1 rounded text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
          title={fullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
        >
          {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      <div ref={containerRef} className="flex-1" />
    </div>
  )
}
