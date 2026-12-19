import yfinance as yf
import pandas as pd
import time
from typing import Optional

NSE_SYMBOLS = {
    "NIFTY": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "FINNIFTY": "NIFTY_FIN_SERVICE.NS",
    "SENSEX": "^BSESN",
    "MIDCPNIFTY": "^NSEMDCP50",
    "RELIANCE": "RELIANCE.NS",
    "TCS": "TCS.NS",
    "INFY": "INFY.NS",
    "HDFCBANK": "HDFCBANK.NS",
    "ICICIBANK": "ICICIBANK.NS",
    "SBIN": "SBIN.NS",
    "KOTAKBANK": "KOTAKBANK.NS",
    "AXISBANK": "AXISBANK.NS",
    "LT": "LT.NS",
    "WIPRO": "WIPRO.NS",
    "BHARTIARTL": "BHARTIARTL.NS",
    "ITC": "ITC.NS",
    "BAJFINANCE": "BAJFINANCE.NS",
    "MARUTI": "MARUTI.NS",
    "ASIANPAINT": "ASIANPAINT.NS",
    "TITAN": "TITAN.NS",
    "NESTLEIND": "NESTLEIND.NS",
    "POWERGRID": "POWERGRID.NS",
    "GOLD": "GC=F",
    "SILVER": "SI=F",
    "CRUDEOIL": "BZ=F",      # Brent crude (MCX reference), was CL=F (WTI)
    "NATURALGAS": "NG=F",
}

PERIOD_MAP = {
    "1m": "1d", "2m": "5d", "5m": "5d", "15m": "1mo",
    "30m": "1mo", "1h": "3mo", "1d": "1y",
}

INDEXES = {"NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX", "MIDCPNIFTY"}
COMMODITIES = {"GOLD", "SILVER", "CRUDEOIL", "NATURALGAS"}

# Cache USD/INR rate — refresh every 5 minutes
_fx_cache: dict = {"rate": 84.0, "ts": 0.0}


def get_usd_inr() -> float:
    now = time.time()
    if now - _fx_cache["ts"] > 300:
        try:
            rate = float(yf.Ticker("USDINR=X").fast_info.last_price or 84.0)
            _fx_cache.update({"rate": rate, "ts": now})
        except Exception:
            pass
    return _fx_cache["rate"]


def to_inr(symbol: str, usd_price: float) -> float:
    """Convert international commodity USD price to approximate MCX INR price."""
    r = get_usd_inr()
    if symbol == "GOLD":
        # GC=F: USD per troy oz → INR per 10g (MCX unit)
        # 1 troy oz = 31.1035g → divide by 3.11035 for per-10g
        return round(usd_price * r / 3.11035, 2)
    if symbol == "SILVER":
        # SI=F: USD per troy oz → INR per kg (MCX unit)
        # 1 troy oz = 31.1035g, 1 kg = 1000g → multiply by 32.1507
        return round(usd_price * r * 32.1507, 2)
    if symbol in ("CRUDEOIL", "NATURALGAS"):
        # BZ=F / NG=F: USD per barrel/MMBtu → INR (direct multiply)
        return round(usd_price * r, 2)
    return round(usd_price, 2)


def get_yf_symbol(symbol: str) -> str:
    return NSE_SYMBOLS.get(symbol.upper(), symbol.upper() + ".NS")


def get_ohlcv(symbol: str, interval: str = "5m", period: Optional[str] = None) -> dict:
    yf_symbol = get_yf_symbol(symbol)
    yf_period = period or PERIOD_MAP.get(interval, "5d")
    ticker = yf.Ticker(yf_symbol)
    df = ticker.history(period=yf_period, interval=interval)
    if df.empty:
        return {"error": f"No data for {symbol}", "candles": []}
    df = df.reset_index()
    df.columns = [str(c).lower() for c in df.columns]
    date_col = "datetime" if "datetime" in df.columns else "date"
    is_commodity = symbol.upper() in COMMODITIES
    candles = []
    for _, row in df.iterrows():
        ts = row[date_col]
        timestamp = int(ts.timestamp()) if hasattr(ts, "timestamp") else int(pd.Timestamp(ts).timestamp())
        o = float(row["open"])
        h = float(row["high"])
        lo = float(row["low"])
        c = float(row["close"])
        if is_commodity:
            o = to_inr(symbol.upper(), o)
            h = to_inr(symbol.upper(), h)
            lo = to_inr(symbol.upper(), lo)
            c = to_inr(symbol.upper(), c)
        candles.append({
            "time": timestamp,
            "open": round(o, 2),
            "high": round(h, 2),
            "low": round(lo, 2),
            "close": round(c, 2),
            "volume": int(row["volume"]) if "volume" in row and not pd.isna(row["volume"]) else 0,
        })
    return {"symbol": symbol, "interval": interval, "candles": candles}


def get_quote(symbol: str) -> dict:
    yf_symbol = get_yf_symbol(symbol)
    ticker = yf.Ticker(yf_symbol)
    info = ticker.fast_info
    ltp_raw = float(info.last_price or 0)
    prev_raw = float(info.previous_close or 0)
    is_commodity = symbol.upper() in COMMODITIES
    ltp = to_inr(symbol.upper(), ltp_raw) if is_commodity else round(ltp_raw, 2)
    prev = to_inr(symbol.upper(), prev_raw) if is_commodity else round(prev_raw, 2)
    hi = to_inr(symbol.upper(), float(info.day_high or 0)) if is_commodity else round(float(info.day_high or 0), 2)
    lo = to_inr(symbol.upper(), float(info.day_low or 0)) if is_commodity else round(float(info.day_low or 0), 2)
    op = to_inr(symbol.upper(), float(info.open or 0)) if is_commodity else round(float(info.open or 0), 2)
    return {
        "symbol": symbol,
        "ltp": ltp,
        "open": op,
        "high": hi,
        "low": lo,
        "prev_close": prev,
        "change": round(ltp - prev, 2),
        "change_pct": round((ltp - prev) / prev * 100, 2) if prev else 0,
    }


def search_symbols(query: str) -> list:
    if not query:
        return []
    q = query.upper().strip()
    result = []
    for sym in NSE_SYMBOLS:
        if q in sym:
            t = "INDEX" if sym in INDEXES else "COMMODITY" if sym in COMMODITIES else "STOCK"
            result.append({"symbol": sym, "type": t})
    return result[:10]
