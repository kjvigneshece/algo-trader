import yfinance as yf
import pandas as pd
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
    "CRUDEOIL": "CL=F",
    "NATURALGAS": "NG=F",
}

PERIOD_MAP = {
    "1m": "1d", "2m": "5d", "5m": "5d", "15m": "1mo",
    "30m": "1mo", "1h": "3mo", "1d": "1y",
}

INDEXES = {"NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX", "MIDCPNIFTY"}
COMMODITIES = {"GOLD", "SILVER", "CRUDEOIL", "NATURALGAS"}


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
    candles = []
    for _, row in df.iterrows():
        ts = row[date_col]
        timestamp = int(ts.timestamp()) if hasattr(ts, "timestamp") else int(pd.Timestamp(ts).timestamp())
        candles.append({
            "time": timestamp,
            "open": round(float(row["open"]), 2),
            "high": round(float(row["high"]), 2),
            "low": round(float(row["low"]), 2),
            "close": round(float(row["close"]), 2),
            "volume": int(row["volume"]) if "volume" in row and not pd.isna(row["volume"]) else 0,
        })
    return {"symbol": symbol, "interval": interval, "candles": candles}


def get_quote(symbol: str) -> dict:
    yf_symbol = get_yf_symbol(symbol)
    ticker = yf.Ticker(yf_symbol)
    info = ticker.fast_info
    ltp = float(info.last_price or 0)
    prev = float(info.previous_close or 0)
    return {
        "symbol": symbol,
        "ltp": round(ltp, 2),
        "open": round(float(info.open or 0), 2),
        "high": round(float(info.day_high or 0), 2),
        "low": round(float(info.day_low or 0), 2),
        "prev_close": round(prev, 2),
        "change": round(ltp - prev, 2),
        "change_pct": round((ltp - prev) / prev * 100, 2) if prev else 0,
    }


def search_symbols(query: str) -> list:
    q = query.upper()
    result = []
    for sym in NSE_SYMBOLS:
        if q in sym:
            t = "INDEX" if sym in INDEXES else "COMMODITY" if sym in COMMODITIES else "STOCK"
            result.append({"symbol": sym, "type": t})
    return result[:10]
