import { create } from 'zustand'
import type { Order, PnLSummary, AnalysisResult, Quote } from '../types'

interface TraderState {
  selectedSymbol: string; selectedInterval: string; selectedInstrumentType: string
  analysis: AnalysisResult | null; quote: Quote | null
  openOrders: Order[]; todaysOrders: Order[]; pnlSummary: PnLSummary | null
  symbolQuotes: Record<string, number>
  setSymbol: (sym: string, type: string) => void
  setInterval: (interval: string) => void
  setAnalysis: (a: AnalysisResult | null) => void
  setQuote: (q: Quote) => void
  setOpenOrders: (orders: Order[]) => void
  setTodaysOrders: (orders: Order[]) => void
  setPnlSummary: (p: PnLSummary) => void
  setSymbolQuotes: (q: Record<string, number>) => void
}

export const useTraderStore = create<TraderState>((set) => ({
  selectedSymbol: 'NIFTY', selectedInterval: '5m', selectedInstrumentType: 'INDEX',
  analysis: null, quote: null, openOrders: [], todaysOrders: [], pnlSummary: null,
  symbolQuotes: {},
  setSymbol: (sym, type) => set({ selectedSymbol: sym, selectedInstrumentType: type, analysis: null }),
  setInterval: (interval) => set({ selectedInterval: interval }),
  setAnalysis: (a) => set({ analysis: a }),
  setQuote: (q) => set({ quote: q }),
  setOpenOrders: (orders) => set({ openOrders: orders }),
  setTodaysOrders: (orders) => set({ todaysOrders: orders }),
  setPnlSummary: (p) => set({ pnlSummary: p }),
  setSymbolQuotes: (q) => set({ symbolQuotes: q }),
}))
