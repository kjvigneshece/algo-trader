import { useEffect, useRef } from 'react'
import { createChart, ColorType, CrosshairMode } from 'lightweight-charts'

interface Candle { time: number; open: number; high: number; low: number; close: number }
interface Trade {
  type: string; price: number
  time_entry?: number; time_exit?: number
  exit?: number; pnl?: number; exit_reason?: string
}

interface Props {
  candles: Candle[]
  trades: Trade[]
  source?: string
}

export default function BacktestChart({ candles, trades, source }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current || !candles.length) return

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#111827' },
        textColor: '#9ca3af',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1f2937' },
        horzLines: { color: '#1f2937' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      timeScale: {
        secondsVisible: false,
        borderColor: '#374151',
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      rightPriceScale: { borderColor: '#374151' },
      width: containerRef.current.clientWidth,
      height: 380,
    })

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: false,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    })

    const sorted = [...candles].sort((a, b) => a.time - b.time)

    // Detect intraday: consecutive candles < 24 hours apart
    const isIntraday = sorted.length > 1 && (sorted[1].time - sorted[0].time) < 86400
    const IST = 19800 // UTC+5:30 in seconds
    const MO = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    const toIST = (ts: number) => new Date((ts + IST) * 1000)

    chart.applyOptions({
      localization: {
        timeFormatter: (ts: number) => {
          const d = toIST(ts)
          if (isIntraday)
            return `${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')} IST`
          return `${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${d.getUTCFullYear()}`
        },
      },
      timeScale: {
        timeVisible: isIntraday,
        tickMarkFormatter: (ts: number, type: number) => {
          const d = toIST(ts)
          if (type === 0) return String(d.getUTCFullYear())
          if (type === 1) return MO[d.getUTCMonth()]
          if (type === 2) return String(d.getUTCDate())
          return `${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')}`
        },
      },
    })

    candleSeries.setData(sorted as any)

    // Build markers
    const markers: any[] = []
    for (const t of trades) {
      if (t.time_entry) {
        const isBuy = t.type === 'BUY'
        markers.push({
          time: t.time_entry,
          position: isBuy ? 'belowBar' : 'aboveBar',
          color: isBuy ? '#26a69a' : '#ef5350',
          shape: isBuy ? 'arrowUp' : 'arrowDown',
          text: `${t.type} ₹${t.price.toLocaleString('en-IN')}`,
          size: 1,
        })
      }
      if (t.time_exit && t.exit !== undefined) {
        const profit = (t.pnl ?? 0) >= 0
        const isBuy = t.type === 'BUY'
        const reason = t.exit_reason === 'TRAIL_SL' ? 'SL' : t.exit_reason === 'EOD' ? 'EOD' : 'Exit'
        const pnlStr = t.pnl !== undefined
          ? ` ${t.pnl >= 0 ? '+' : ''}₹${t.pnl.toLocaleString('en-IN')}`
          : ''
        markers.push({
          time: t.time_exit,
          position: isBuy ? 'aboveBar' : 'belowBar',
          color: profit ? '#26a69a' : '#ef5350',
          shape: isBuy ? 'arrowDown' : 'arrowUp',
          text: `${reason} ₹${t.exit.toLocaleString('en-IN')}${pnlStr}`,
          size: 1,
        })
      }
    }

    markers.sort((a, b) => (a.time as number) - (b.time as number))
    candleSeries.setMarkers(markers)
    chart.timeScale().fitContent()

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth })
      }
    }
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      chart.remove()
    }
  }, [candles, trades])

  if (!candles.length) return null

  const entryCount = trades.filter(t => t.time_entry).length
  const exitCount  = trades.filter(t => t.time_exit).length

  return (
    <div className="mt-4 bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-gray-300">Trade Chart</span>
          {source && (
            <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${
              source === 'angel_one'
                ? 'bg-blue-900/40 text-blue-300'
                : 'bg-gray-800 text-gray-500'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${source === 'angel_one' ? 'bg-blue-400' : 'bg-gray-500'}`} />
              {source === 'angel_one' ? 'Angel One' : 'Yahoo Finance'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-teal-500" />
            {entryCount} entries
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-red-500" />
            {exitCount} exits
          </span>
          <span>{candles.length} candles</span>
        </div>
      </div>
      <div ref={containerRef} className="w-full" />
    </div>
  )
}
