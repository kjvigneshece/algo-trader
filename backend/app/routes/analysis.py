from fastapi import APIRouter, Query
from app.broker.data_feed import get_ohlcv, get_quote
from app.analysis.indicators import compute_indicators
from app.analysis.patterns import detect_patterns
from app.analysis.ai_engine import analyze_with_groq

router = APIRouter(prefix="/api/analysis", tags=["analysis"])

@router.get("/{symbol}")
async def analyze(symbol: str, interval: str = Query("5m")):
    data = get_ohlcv(symbol, interval)
    if "error" in data:
        return data
    candles = data["candles"]
    quote = get_quote(symbol)
    price = quote.get("ltp") or (candles[-1]["close"] if candles else 0)
    indicators = compute_indicators(candles)
    patterns = detect_patterns(candles)
    suggestion = analyze_with_groq(symbol, price, interval, indicators, patterns, candles)
    return {"symbol":symbol,"current_price":price,"interval":interval,
            "indicators":indicators,"patterns":patterns,"suggestion":suggestion}
