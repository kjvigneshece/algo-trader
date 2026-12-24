import { useEffect, useRef, useState, useMemo } from 'react'
import { createChart, ColorType, CrosshairMode, LineStyle } from 'lightweight-charts'
import { Maximize2, Minimize2 } from 'lucide-react'
import type { Candle, Indicators, Order, Pattern, Suggestion } from '../../types'

interface Props {
  candles: Candle[]
  indicators: Indicators | null
  symbol: string
  interval: string
  source?: string
  orders?: Order[]
  patterns?: Pattern[]
  suggestion?: Suggestion | null
}

const INTRADAY = new Set(['1m', '5m', '15m', '30m'])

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

// Ensure UTC interpretation — SQLite may return naive timestamps without 'Z'
function parseTs(s: string | null | undefined): number | null {
  if (!s) return null
  const utc = /[Zz]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s + 'Z'
  const ms = new Date(utc).getTime()
  return isNaN(ms) ? null : ms / 1000
}

type IndKey = 'bb' | 'ema20' | 'ema50' | 'vwap'

export default function LiveChart({ candles, indicators, symbol, interval, source, orders, patterns, suggestion }: Props) {
  const containerRef    = useRef<HTMLDivElement>(null)
  const chartRef        = useRef<any>(null)
  const candleSeriesRef = useRef<any>(null)
  const volSeriesRef    = useRef<any>(null)
  const orbLineRefs     = useRef<any[]>([])
  const suggLineRefs    = useRef<any[]>([])
  const bbURef   = useRef<any>(null)
  const bbMRef   = useRef<any>(null)
  const bbLRef   = useRef<any>(null)
  const ema20Ref = useRef<any>(null)
  const ema50Ref = useRef<any>(null)
  const vwapRef  = useRef<any>(null)
  // Track whether we've set initial visible range for the current symbol
  const fittedSymbol = useRef('')

  const [fullscreen, setFullscreen] = useState(false)
  const [vis, setVis] = useState<Record<IndKey, boolean>>({ bb: false, ema20: false, ema50: false, vwap: false })

  const sorted = useMemo(() => [...candles].sort((a, b) => a.time - b.time), [candles])
  const orb    = useMemo(() => getOrb(sorted, interval), [sorted, interval])

  const toggleInd = (k: IndKey) => setVis(v => ({ ...v, [k]: !v[k] }))

  // ── Create chart once ────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return
    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0f1117' },
        textColor: '#94a3b8',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { visible: false },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: '#1e293b',
        scaleMargins: { top: 0.08, bottom: 0.12 },
        textColor: '#cbd5e1',
      },
      timeScale: {
        borderColor: '#1e293b',
        secondsVisible: false,
        barSpacing: 10,
        minBarSpacing: 2,
        lockVisibleTimeRangeOnResize: true,
        rightOffset: 12,
      },
    })
    chartRef.current = chart

    const candleSeries = chart.addCandlestickSeries({
      upColor:         '#089981',
      downColor:       '#f23645',
      borderUpColor:   '#089981',
      borderDownColor: '#f23645',
      wickUpColor:     '#089981',
      wickDownColor:   '#f23645',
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

  // On symbol change: reset fit flag so next data load re-sets the view
  useEffect(() => {
    fittedSymbol.current = ''
  }, [symbol])

  // ── IST timezone formatting for all chart timestamps ────────────────────
  useEffect(() => {
    if (!chartRef.current) return
    const isIntra = INTRADAY.has(interval) || ['3m','1h'].includes(interval)
    const IST = 19800 // UTC+5:30 offset in seconds
    const MO = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    chartRef.current.applyOptions({
      localization: {
        timeFormatter: (ts: number) => {
          const d = new Date((ts + IST) * 1000)
          if (isIntra)
            return `${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')} IST`
          return `${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${d.getUTCFullYear()}`
        },
      },
      timeScale: {
        timeVisible: isIntra,
        tickMarkFormatter: (ts: number, type: number) => {
          const d = new Date((ts + IST) * 1000)
          if (type === 0) return String(d.getUTCFullYear())
          if (type === 1) return MO[d.getUTCMonth()]
          if (type === 2) return String(d.getUTCDate())
          return `${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')}`
        },
      },
    })
  }, [interval])

  // ── Candles + volume + indicators + ORB lines ───────────────────────────
  useEffect(() => {
    if (!candleSeriesRef.current || sorted.length === 0) return

    candleSeriesRef.current.setData(
      sorted.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }))
    )
    volSeriesRef.current?.setData(
      sorted.map(c => ({
        time: c.time, value: c.volume,
        color: c.close >= c.open ? 'rgba(8,153,129,0.3)' : 'rgba(242,54,69,0.3)',
      }))
    )

    if (indicators && chartRef.current) {
      // Helper to toggle a single-line series
      const toggleSeries = (
        ref: React.MutableRefObject<any>,
        on: boolean,
        opts: object,
        data: any[],
        valKey: string
      ) => {
        if (on && data.length) {
          if (!ref.current) ref.current = chartRef.current.addLineSeries(opts)
          ref.current.applyOptions({ visible: true })
          ref.current.setData(data.map((x: any) => ({ time: x.time, value: x[valKey] })))
        } else if (ref.current) {
          ref.current.applyOptions({ visible: false })
        }
      }

      // BB (3 series)
      if (vis.bb && indicators.bb_series?.length) {
        if (!bbURef.current) {
          bbURef.current = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.8)', lineWidth: 1, priceLineVisible: false })
          bbMRef.current = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.4)', lineWidth: 1, lineStyle: 2, priceLineVisible: false })
          bbLRef.current = chartRef.current.addLineSeries({ color: 'rgba(99,102,241,0.8)', lineWidth: 1, priceLineVisible: false })
        }
        bbURef.current.applyOptions({ visible: true })
        bbMRef.current?.applyOptions({ visible: true })
        bbLRef.current?.applyOptions({ visible: true })
        bbURef.current.setData(indicators.bb_series.map((x: any) => ({ time: x.time, value: x.bb_upper })))
        bbMRef.current?.setData(indicators.bb_series.map((x: any) => ({ time: x.time, value: x.bb_mid })))
        bbLRef.current?.setData(indicators.bb_series.map((x: any) => ({ time: x.time, value: x.bb_lower })))
      } else if (bbURef.current) {
        bbURef.current.applyOptions({ visible: false })
        bbMRef.current?.applyOptions({ visible: false })
        bbLRef.current?.applyOptions({ visible: false })
      }

      toggleSeries(ema20Ref, vis.ema20, { color: '#f59e0b', lineWidth: 1, priceLineVisible: false }, indicators.ema20_series || [], 'ema20')
      toggleSeries(ema50Ref, vis.ema50, { color: '#3b82f6', lineWidth: 1, priceLineVisible: false }, indicators.ema50_series || [], 'ema50')
      toggleSeries(vwapRef,  vis.vwap,  { color: '#a78bfa', lineWidth: 1, lineStyle: 1, priceLineVisible: false }, indicators.vwap_series || [], 'vwap')
    }

    // ORB lines — axisLabelVisible:true shows highlighted price on right axis
    orbLineRefs.current.forEach(pl => { try { candleSeriesRef.current.removePriceLine(pl) } catch {} })
    orbLineRefs.current = []
    if (orb) {
      orbLineRefs.current.push(
        candleSeriesRef.current.createPriceLine({
          price: orb.high, color: '#f59e0b', lineWidth: 1,
          lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'ORB H',
        }),
        candleSeriesRef.current.createPriceLine({
          price: orb.low, color: '#fb923c', lineWidth: 1,
          lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'ORB L',
        })
      )
    }

    // Set initial visible range once per symbol (preserve user zoom on subsequent refreshes)
    if (fittedSymbol.current !== symbol && chartRef.current) {
      fittedSymbol.current = symbol
      // Show last N candles based on interval (candle-index range is more reliable than time-based)
      const SHOW: Record<string, number> = { '1m': 390, '5m': 250, '15m': 200, '30m': 150, '1h': 120, '1d': 90 }
      const n = SHOW[interval] ?? 200
      const total = sorted.length
      chartRef.current.timeScale().setVisibleLogicalRange({
        from: Math.max(0, total - n) - 0.5,
        to: total - 0.5,
      })
    }
  }, [sorted, indicators, orb, vis, symbol, interval])

  // ── Buy / sell / exit arrow markers + pattern markers ───────────────────
  useEffect(() => {
    if (!candleSeriesRef.current || !sorted.length) return
    const markers: any[] = []

    // Order markers
    for (const order of (orders || [])) {
      const entryTs = parseTs(order.created_at)
      if (entryTs !== null) {
        const n = sorted.reduce((b, c) => Math.abs(c.time - entryTs) < Math.abs(b.time - entryTs) ? c : b)
        markers.push({
          time: n.time,
          position: order.side === 'BUY' ? 'belowBar' : 'aboveBar',
          shape:    order.side === 'BUY' ? 'arrowUp'  : 'arrowDown',
          color:    order.side === 'BUY' ? '#089981'  : '#f23645',
          text:     order.side === 'BUY' ? 'B'        : 'S',
          size: 1,
        })
      }
      if (order.closed_at && order.exit_price != null) {
        const exitTs = parseTs(order.closed_at)
        if (exitTs !== null) {
          const n = sorted.reduce((b, c) => Math.abs(c.time - exitTs) < Math.abs(b.time - exitTs) ? c : b)
          markers.push({ time: n.time, position: order.side === 'BUY' ? 'aboveBar' : 'belowBar',
            shape: 'circle', color: '#60a5fa', text: 'X', size: 1 })
        }
      }
    }

    // Pattern markers — plotted on the last CLOSED candle (second-to-last in sorted)
    const patternCandle = sorted.length >= 2 ? sorted[sorted.length - 2] : null
    if (patternCandle && patterns?.length) {
      // Show only entry-interval patterns (skip higher-TF ones tagged with [1H] etc.)
      const entryPatterns = patterns.filter(p => !/\[.+\]/.test(p.name))
      for (const p of entryPatterns) {
        const isBull = p.type === 'bullish'
        const isBear = p.type === 'bearish'
        // Short label — take first word or abbreviation
        const label = p.name.length <= 4 ? p.name
          : p.name.split(/\s+/).map((w: string) => w[0]).join('').toUpperCase()
        markers.push({
          time:     patternCandle.time,
          position: isBull ? 'belowBar' : 'aboveBar',
          shape:    isBull ? 'arrowUp' : isBear ? 'arrowDown' : 'circle',
          color:    isBull ? '#10b981' : isBear ? '#ef4444' : '#f59e0b',
          text:     label,
          size: 1,
        })
      }
    }

    markers.sort((a, b) => (a.time as number) - (b.time as number))
    candleSeriesRef.current.setMarkers(markers)
  }, [orders, patterns, sorted])

  // ── AI suggestion price lines (entry / target / SL) ─────────────────────
  useEffect(() => {
    if (!candleSeriesRef.current) return
    // Remove old suggestion lines
    suggLineRefs.current.forEach(pl => { try { candleSeriesRef.current.removePriceLine(pl) } catch {} })
    suggLineRefs.current = []
    if (!suggestion) return
    const { entry, target, stop_loss, direction } = suggestion
    if (!entry) return
    const isCE = direction === 'CE'
    suggLineRefs.current.push(
      candleSeriesRef.current.createPriceLine({
        price: entry, color: '#60a5fa', lineWidth: 1,
        lineStyle: LineStyle.Dashed, axisLabelVisible: true,
        title: `Entry`,
      }),
      candleSeriesRef.current.createPriceLine({
        price: target, color: isCE ? '#10b981' : '#ef4444', lineWidth: 1,
        lineStyle: LineStyle.Dotted, axisLabelVisible: true,
        title: `TGT`,
      }),
      candleSeriesRef.current.createPriceLine({
        price: stop_loss, color: isCE ? '#ef4444' : '#10b981', lineWidth: 1,
        lineStyle: LineStyle.Dotted, axisLabelVisible: true,
        title: `SL`,
      }),
    )
  }, [suggestion])

  // ── Escape key exits fullscreen ──────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape' && fullscreen) setFullscreen(false) }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [fullscreen])

  const IND_BTNS: { key: IndKey; label: string; on: string; off: string }[] = [
    { key: 'bb',    label: 'BB',    on: 'text-indigo-300 bg-indigo-900/50 ring-1 ring-indigo-700', off: 'text-gray-500 hover:text-gray-300 hover:bg-gray-800' },
    { key: 'ema20', label: 'EMA20', on: 'text-yellow-300 bg-yellow-900/50 ring-1 ring-yellow-700', off: 'text-gray-500 hover:text-gray-300 hover:bg-gray-800' },
    { key: 'ema50', label: 'EMA50', on: 'text-blue-300 bg-blue-900/50 ring-1 ring-blue-700',       off: 'text-gray-500 hover:text-gray-300 hover:bg-gray-800' },
    { key: 'vwap',  label: 'VWAP',  on: 'text-purple-300 bg-purple-900/50 ring-1 ring-purple-700', off: 'text-gray-500 hover:text-gray-300 hover:bg-gray-800' },
  ]

  return (
    <div className={`bg-[#0f1117] overflow-hidden flex flex-col ${
      fullscreen ? 'fixed inset-0 z-50' : 'rounded-xl h-full'
    }`}>
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-[#131722] border-b border-gray-800 shrink-0">
        <span className="font-semibold text-white text-sm">{symbol}</span>
        <span className="text-xs text-gray-500 border-r border-gray-700 pr-2 mr-1">{interval}</span>
        <div className="flex gap-1 items-center">
          {IND_BTNS.map(b => (
            <button
              key={b.key}
              onClick={() => toggleInd(b.key)}
              className={`px-1.5 py-0.5 rounded text-xs font-medium transition-all ${vis[b.key] ? b.on : b.off}`}
            >
              {b.label}
            </button>
          ))}
          {orb && INTRADAY.has(interval) && (
            <span className="px-1.5 py-0.5 rounded text-xs text-amber-400/80 bg-amber-900/20 ml-1">ORB</span>
          )}
        </div>
        {source && (
          <span className={`ml-2 flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${
            source === 'angel_one'
              ? 'bg-blue-900/40 text-blue-300'
              : 'bg-gray-800 text-gray-500'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${source === 'angel_one' ? 'bg-blue-400' : 'bg-gray-500'}`} />
            {source === 'angel_one' ? 'Angel One' : 'Yahoo Finance'}
          </span>
        )}
        <button
          onClick={() => setFullscreen(f => !f)}
          className="ml-auto p-1 rounded text-gray-500 hover:text-white hover:bg-gray-700 transition-colors"
          title={fullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
        >
          {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      <div ref={containerRef} className="flex-1" />
    </div>
  )
}
