import { useEffect, useRef } from 'react'
import { createChart, ColorType, CrosshairMode } from 'lightweight-charts'
import type { Candle, Indicators } from '../../types'

interface Props { candles: Candle[]; indicators: Indicators | null; symbol: string; interval: string }

export default function LiveChart({ candles, indicators, symbol, interval }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<any>(null)
  const candleSeriesRef = useRef<any>(null)
  const volSeriesRef = useRef<any>(null)

  useEffect(() => {
    if (!containerRef.current) return
    const chart = createChart(containerRef.current, {
      layout: { background: { type: ColorType.Solid, color: '#0f172a' }, textColor: '#94a3b8' },
      grid: { vertLines: { color: '#1e293b' }, horzLines: { color: '#1e293b' } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#1e293b' },
      timeScale: { borderColor: '#1e293b', timeVisible: true, secondsVisible: false },
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
    })
    chartRef.current = chart
    const candleSeries = chart.addCandlestickSeries({
      upColor: '#22c55e', downColor: '#ef4444',
      borderUpColor: '#22c55e', borderDownColor: '#ef4444',
      wickUpColor: '#22c55e', wickDownColor: '#ef4444',
    })
    candleSeriesRef.current = candleSeries
    const volSeries = chart.addHistogramSeries({ color: '#334155', priceFormat: { type: 'volume' }, priceScaleId: 'vol' })
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } })
    volSeriesRef.current = volSeries
    const obs = new ResizeObserver(() => {
      if (containerRef.current)
        chart.applyOptions({ width: containerRef.current.clientWidth, height: containerRef.current.clientHeight })
    })
    obs.observe(containerRef.current)
    return () => { obs.disconnect(); chart.remove() }
  }, [])

  useEffect(() => {
    if (!candleSeriesRef.current || candles.length === 0) return
    const sorted = [...candles].sort((a, b) => a.time - b.time)
    candleSeriesRef.current.setData(sorted.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })))
    if (volSeriesRef.current)
      volSeriesRef.current.setData(sorted.map(c => ({ time: c.time, value: c.volume, color: c.close >= c.open ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)' })))
    if (indicators && chartRef.current) {
      if (indicators.bb_series?.length) {
        const bbU = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.6)', lineWidth: 1, priceLineVisible: false })
        const bbM = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.4)', lineWidth: 1, lineStyle: 2, priceLineVisible: false })
        const bbL = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.6)', lineWidth: 1, priceLineVisible: false })
        bbU.setData(indicators.bb_series.map(x => ({ time: x.time, value: x.bb_upper })))
        bbM.setData(indicators.bb_series.map(x => ({ time: x.time, value: x.bb_mid })))
        bbL.setData(indicators.bb_series.map(x => ({ time: x.time, value: x.bb_lower })))
      }
      if (indicators.ema20_series?.length) {
        const e20 = chartRef.current.addLineSeries({ color: '#f59e0b', lineWidth: 1, priceLineVisible: false })
        e20.setData(indicators.ema20_series.map(x => ({ time: x.time, value: x.ema20 })))
      }
      if (indicators.ema50_series?.length) {
        const e50 = chartRef.current.addLineSeries({ color: '#3b82f6', lineWidth: 1, priceLineVisible: false })
        e50.setData(indicators.ema50_series.map(x => ({ time: x.time, value: x.ema50 })))
      }
      if (indicators.vwap_series?.length) {
        const vw = chartRef.current.addLineSeries({ color: '#a78bfa', lineWidth: 1, lineStyle: 1, priceLineVisible: false })
        vw.setData(indicators.vwap_series.map(x => ({ time: x.time, value: x.vwap })))
      }
    }
    chartRef.current?.timeScale().fitContent()
  }, [candles, indicators])

  return (
    <div className="bg-gray-950 rounded-xl overflow-hidden h-full flex flex-col">
      <div className="flex items-center gap-3 px-4 py-2 bg-gray-900 border-b border-gray-800">
        <span className="font-bold text-white">{symbol}</span>
        <span className="text-xs text-gray-500">{interval}</span>
        <div className="flex gap-2 ml-auto text-xs">
          <span className="text-yellow-400">— EMA20</span><span className="text-blue-400">— EMA50</span>
          <span className="text-indigo-400">— BB</span><span className="text-purple-400">— VWAP</span>
        </div>
      </div>
      <div ref={containerRef} className="flex-1" />
    </div>
  )
}
