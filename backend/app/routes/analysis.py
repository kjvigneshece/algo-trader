from fastapi import APIRouter, Query
import asyncio
from app.broker.data_feed import get_ohlcv_async, get_quote
from app.analysis.indicators import compute_indicators
from app.analysis.patterns import detect_patterns
from app.analysis.ai_engine import analyze_with_groq

router = APIRouter(prefix="/api/analysis", tags=["analysis"])

# For every short-term interval, also fetch the 1H for trend direction.
# This keeps the CE/PE recommendation stable when switching 5m→15m→30m.
TREND_TF = {
    "1m":  "1h",
    "5m":  "1h",
    "15m": "1h",
    "30m": "1h",
    "1h":  "1d",
    "1d":  "1d",
}

@router.get("/{symbol}")
async def analyze(symbol: str, interval: str = Query("5m")):
    trend_interval = TREND_TF.get(interval, "1h")
    fetch_trend = trend_interval != interval

    # Fetch both timeframes in parallel to keep latency low
    tasks = [get_ohlcv_async(symbol, interval)]
    if fetch_trend:
        tasks.append(get_ohlcv_async(symbol, trend_interval))
    fetched = await asyncio.gather(*tasks)

    ohlcv       = fetched[0]
    ohlcv_trend = fetched[1] if fetch_trend else fetched[0]

    if "error" in ohlcv:
        return ohlcv

    candles       = ohlcv.get("candles", [])
    candles_trend = ohlcv_trend.get("candles", [])

    quote = get_quote(symbol)
    price = quote.get("ltp") or (candles[-1]["close"] if candles else 0)

    # Indicators + patterns for the selected (entry) interval
    indicators = compute_indicators(candles)
    patterns   = detect_patterns(candles)

    # Higher-timeframe trend context
    trend_context  = None
    trend_patterns = []
    if fetch_trend and candles_trend:
        ind_t = compute_indicators(candles_trend)
        trend_patterns = detect_patterns(candles_trend)
        if ind_t:
            trend_context = {
                "interval":          trend_interval,
                "rsi":               ind_t.get("rsi"),
                "price_above_ema20": ind_t.get("price_above_ema20"),
                "price_above_ema50": ind_t.get("price_above_ema50"),
                "macd_crossover":    ind_t.get("macd_crossover"),
                "macd_crossunder":   ind_t.get("macd_crossunder"),
                "macd":              ind_t.get("macd"),
            }

    # Merge patterns, labelling higher-TF ones so the AI knows the source
    all_patterns = patterns + [
        {**p, "name": f"{p['name']} [{trend_interval.upper()}]"}
        for p in trend_patterns[:3]
    ]

    suggestion = analyze_with_groq(
        symbol, price, interval, indicators, all_patterns, candles, trend_context
    )

    return {
        "symbol":        symbol,
        "current_price": price,
        "interval":      interval,
        "indicators":    indicators,
        "patterns":      all_patterns,
        "suggestion":    suggestion,
    }
