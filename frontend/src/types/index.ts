export interface Candle {
  time: number; open: number; high: number; low: number; close: number; volume: number
}
export interface Quote {
  symbol: string; ltp: number; open: number; high: number; low: number
  prev_close: number; change: number; change_pct: number
}
export interface Pattern {
  name: string; type: 'bullish' | 'bearish' | 'neutral'; description: string
}
export interface Indicators {
  rsi: number | null; macd: number | null; macd_signal: number | null; macd_hist: number | null
  bb_upper: number | null; bb_mid: number | null; bb_lower: number | null
  ema20: number | null; ema50: number | null; ema200: number | null; atr: number | null; vwap: number | null
  macd_crossover: boolean; macd_crossunder: boolean
  rsi_overbought: boolean; rsi_oversold: boolean
  price_above_ema20: boolean; price_above_ema50: boolean
  bb_series: Array<{ time: number; bb_upper: number; bb_mid: number; bb_lower: number }>
  ema20_series: Array<{ time: number; ema20: number }>
  ema50_series: Array<{ time: number; ema50: number }>
  vwap_series: Array<{ time: number; vwap: number }>
}
export interface Lenses {
  edge?: string; regime?: string; session?: string; traps?: string
  entry?: string; correlation?: string; signal?: string
}
export interface Suggestion {
  direction: 'CE' | 'PE'; entry: number; target: number; stop_loss: number
  confidence: number; risk_reward: number; trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL'
  reasoning: string; key_levels: { support: number; resistance: number }
  source: 'groq' | 'rule_based'; model?: string; lenses?: Lenses
}
export interface TrendBias {
  interval: string; direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL'; rsi?: number | null; aligned: boolean
}
export interface AnalysisResult {
  symbol: string; current_price: number; interval: string
  indicators: Indicators; patterns: Pattern[]; suggestion: Suggestion
  trend_bias?: TrendBias | null; insights?: string
}
export interface Order {
  id: number; symbol: string; instrument_type: string; side: 'BUY' | 'SELL'
  quantity: number; entry_price: number; exit_price: number | null
  target_price: number | null; sl_price: number | null
  status: 'PENDING' | 'OPEN' | 'COMPLETE' | 'CANCELLED'
  order_type: string; validity?: string; placed_at_price?: number | null
  pnl: number | null; notes: string | null
  created_at: string; closed_at: string | null
}
export interface PnLSummary {
  realized_pnl: number; open_positions: number; total_trades: number
  winning_trades: number; losing_trades: number
}
export interface InstrumentOption {
  symbol: string; type: 'INDEX' | 'STOCK' | 'COMMODITY'
}
export interface BacktestResult {
  symbol: string; strategy: string; start_date: string; end_date: string
  initial_capital: number; final_capital: number; total_pnl: number
  total_trades: number; winning_trades: number; losing_trades: number
  win_rate: number; avg_win: number; avg_loss: number; max_drawdown: number; sharpe_ratio: number
  equity_curve: Array<{ date: string; equity: number }>
  trades: Array<{
    type: string; price: number; date: string
    exit?: number; pnl?: number; date_exit?: string; exit_reason?: string
    time_entry?: number; time_exit?: number
  }>
  candles?: Array<{ time: number; open: number; high: number; low: number; close: number }>
  source?: string
}
export interface AlgoConfig {
  symbol: string; mode: 'paper' | 'live'; broker?: 'paper' | 'angel_one';
  interval: string; quantity: number; min_confidence: number
  validity: 'DAY' | 'CNC' | 'auto'
}
export interface AlgoStatus {
  session_key: string; symbol: string; mode: string; running: boolean; interval: string
  quantity: number; min_confidence: number; validity: string
  last_signal?: { direction: string; confidence: number; time: string; source: string } | null
  last_order?: { direction: string; entry: number; time: string; mode: string } | null
  last_error?: string | null
  log: string[]
}
