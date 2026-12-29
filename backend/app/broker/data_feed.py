import asyncio
import json
import logging
import threading
import time
from datetime import datetime, timedelta
from typing import Optional

import httpx
import pandas as pd
import yfinance as yf

logger = logging.getLogger(__name__)

NSE_SYMBOLS = {
    # Indices
    "NIFTY":       "^NSEI",
    "BANKNIFTY":   "^NSEBANK",
    "FINNIFTY":    "NIFTY_FIN_SERVICE.NS",
    "SENSEX":      "^BSESN",
    "MIDCPNIFTY":  "^NSEMDCP50",
    # Technology
    "TCS":         "TCS.NS",
    "INFY":        "INFY.NS",
    "WIPRO":       "WIPRO.NS",
    "HCLTECH":     "HCLTECH.NS",
    "TECHM":       "TECHM.NS",
    "LTIM":        "LTIM.NS",
    "MPHASIS":     "MPHASIS.NS",
    "PERSISTENT":  "PERSISTENT.NS",
    "COFORGE":     "COFORGE.NS",
    # Banking & Finance
    "HDFCBANK":    "HDFCBANK.NS",
    "ICICIBANK":   "ICICIBANK.NS",
    "SBIN":        "SBIN.NS",
    "KOTAKBANK":   "KOTAKBANK.NS",
    "AXISBANK":    "AXISBANK.NS",
    "BAJFINANCE":  "BAJFINANCE.NS",
    "BAJAJFINSV":  "BAJAJFINSV.NS",
    "INDUSINDBK":  "INDUSINDBK.NS",
    "FEDERALBNK":  "FEDERALBNK.NS",
    "BANDHANBNK":  "BANDHANBNK.NS",
    "IDFCFIRSTB":  "IDFCFIRSTB.NS",
    "PNB":         "PNB.NS",
    "CANBK":       "CANBK.NS",
    "BANKBARODA":  "BANKBARODA.NS",
    # Energy
    "RELIANCE":    "RELIANCE.NS",
    "ONGC":        "ONGC.NS",
    "BPCL":        "BPCL.NS",
    "IOC":         "IOC.NS",
    "NTPC":        "NTPC.NS",
    "POWERGRID":   "POWERGRID.NS",
    "COALINDIA":   "COALINDIA.NS",
    "TATAPOWER":   "TATAPOWER.NS",
    "ADANIENT":    "ADANIENT.NS",
    "ADANIPORTS":  "ADANIPORTS.NS",
    "ADANIGREEN":  "ADANIGREEN.NS",
    # Auto
    "MARUTI":      "MARUTI.NS",
    "TATAMOTORS":  "TATAMOTORS.NS",
    "BAJAJ-AUTO":  "BAJAJ-AUTO.NS",
    "HEROMOTOCO":  "HEROMOTOCO.NS",
    "EICHERMOT":   "EICHERMOT.NS",
    "M&M":         "M&M.NS",
    "TVSMOTOR":    "TVSMOTOR.NS",
    "ASHOKLEY":    "ASHOKLEY.NS",
    # Pharma & Healthcare
    "SUNPHARMA":   "SUNPHARMA.NS",
    "DRREDDY":     "DRREDDY.NS",
    "CIPLA":       "CIPLA.NS",
    "DIVISLAB":    "DIVISLAB.NS",
    "APOLLOHOSP":  "APOLLOHOSP.NS",
    "LUPIN":       "LUPIN.NS",
    "AUROPHARMA":  "AUROPHARMA.NS",
    "TORNTPHARM":  "TORNTPHARM.NS",
    # FMCG & Consumer
    "HINDUNILVR":  "HINDUNILVR.NS",
    "ITC":         "ITC.NS",
    "NESTLEIND":   "NESTLEIND.NS",
    "BRITANNIA":   "BRITANNIA.NS",
    "TATACONSUM":  "TATACONSUM.NS",
    "DABUR":       "DABUR.NS",
    "MARICO":      "MARICO.NS",
    "COLPAL":      "COLPAL.NS",
    # Metals & Materials
    "TATASTEEL":   "TATASTEEL.NS",
    "JSWSTEEL":    "JSWSTEEL.NS",
    "HINDALCO":    "HINDALCO.NS",
    "VEDL":        "VEDL.NS",
    "SAIL":        "SAIL.NS",
    "NMDC":        "NMDC.NS",
    # Cement & Construction
    "ULTRACEMCO":  "ULTRACEMCO.NS",
    "GRASIM":      "GRASIM.NS",
    "SHREECEM":    "SHREECEM.NS",
    "AMBUJACEM":   "AMBUJACEM.NS",
    "ACC":         "ACC.NS",
    "LT":          "LT.NS",
    # Others
    "ASIANPAINT":  "ASIANPAINT.NS",
    "TITAN":       "TITAN.NS",
    "BHARTIARTL":  "BHARTIARTL.NS",
    "ZOMATO":      "ZOMATO.NS",
    "IRCTC":       "IRCTC.NS",
    "HAL":         "HAL.NS",
    "BEL":         "BEL.NS",
    "LTTS":        "LTTS.NS",
    "DMART":       "DMART.NS",
    "PIDILITIND":  "PIDILITIND.NS",
    "BERGEPAINT":  "BERGEPAINT.NS",
    "GODREJCP":    "GODREJCP.NS",
    "TRENT":       "TRENT.NS",
    "DIXON":       "DIXON.NS",
    "ASTRAL":      "ASTRAL.NS",
    "POLYCAB":     "POLYCAB.NS",
    # Commodities (MCX)
    "GOLD":        "GC=F",
    "SILVER":      "SI=F",
    "CRUDEOIL":    "CL=F",      # NYMEX WTI (MCX follows WTI, not Brent)
    "NATURALGAS":  "NG=F",
}

PERIOD_MAP = {
    "1m": "1d", "2m": "5d", "5m": "5d", "15m": "1mo",
    "30m": "1mo", "1h": "3mo", "1d": "1y",
}

INDEXES = {"NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX", "MIDCPNIFTY"}
COMMODITIES = {"GOLD", "SILVER", "CRUDEOIL", "NATURALGAS"}

# ---------------------------------------------------------------------------
# Shared cache: every user / WebSocket asking for the same thing within the TTL
# gets ONE Yahoo request between them. Also keeps serving the last good data
# if Yahoo rate-limits us (429) instead of failing.
# ---------------------------------------------------------------------------
QUOTE_TTL = 5  # seconds
OHLCV_TTL = {"1m": 20, "2m": 30, "5m": 30, "15m": 60, "30m": 90, "1h": 180, "1d": 600}
RETRY_AFTER_ERROR = 15  # seconds before trying Yahoo again after a failure

_cache: dict = {}  # key -> (timestamp, value)
_locks: dict = {}
_locks_guard = threading.Lock()


def _lock_for(key):
    with _locks_guard:
        return _locks.setdefault(key, threading.Lock())


def _cached(key, ttl, fetch):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    with _lock_for(key):
        # another thread may have refreshed it while we waited for the lock
        hit = _cache.get(key)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        try:
            value = fetch()
        except Exception as e:
            logger.warning("Yahoo fetch failed for %s: %s", key, e)
            if hit:
                # serve stale data, and don't retry for a few seconds
                _cache[key] = (time.time() - ttl + RETRY_AFTER_ERROR, hit[1])
                return hit[1]
            raise
        if isinstance(value, dict) and value.get("error"):
            # cache "no data" answers briefly so we don't hammer Yahoo
            _cache[key] = (time.time() - ttl + RETRY_AFTER_ERROR, value)
        else:
            _cache[key] = (time.time(), value)
        return value


# Cache USD/INR rate — refresh every 5 minutes
_fx_cache: dict = {"rate": 84.0, "ts": 0.0}


def _last_close(yf_symbol: str) -> float:
    df = yf.Ticker(yf_symbol).history(period="5d", interval="1d")
    df = df.dropna(subset=["Close"])
    if df.empty:
        raise ValueError(f"No data for {yf_symbol}")
    return float(df["Close"].iloc[-1])


def get_usd_inr() -> float:
    now = time.time()
    if now - _fx_cache["ts"] > 300:
        try:
            rate = _last_close("USDINR=X")
            _fx_cache.update({"rate": rate or _fx_cache["rate"], "ts": now})
        except Exception:
            # keep the old rate, and retry in ~1 minute rather than on every call
            _fx_cache["ts"] = now - 240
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


# ---------------------------------------------------------------------------
# Candles
# ---------------------------------------------------------------------------
_ANGEL_INTERVALS = {"1m", "3m", "5m", "15m", "30m", "1h", "1d"}
_PERIOD_TO_DAYS  = {"1d": 2, "5d": 7, "1mo": 35, "3mo": 95, "6mo": 185, "1y": 370, "2y": 740}

def _fetch_ohlcv(symbol: str, interval: str, period: Optional[str]) -> dict:
    yf_symbol  = get_yf_symbol(symbol)
    yf_period  = period or PERIOD_MAP.get(interval, "5d")
    is_commodity = symbol.upper() in COMMODITIES

    df             = None
    from_angel_one = False

    # ── Primary: Angel One when connected (real NSE/MCX data, correct IST timestamps) ──
    if interval in _ANGEL_INTERVALS:
        try:
            from app.broker.angel_one import ensure_connected, get_historical_chunked, disconnect
            if ensure_connected():
                days  = _PERIOD_TO_DAYS.get(yf_period, 35)
                start = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d")
                end   = datetime.now().strftime("%Y-%m-%d")
                ao_df = get_historical_chunked(symbol.upper(), start, end, interval)
                if not ao_df.empty and len(ao_df) >= 5:
                    df = ao_df.reset_index()
                    df.columns = [str(c).lower() for c in df.columns]
                    from_angel_one = True
                    logger.info("Angel One live chart: %d %s candles for %s", len(df), interval, symbol)
                else:
                    # Empty result while "connected" = likely stale/expired token
                    # Clear session so next request tries a fresh login
                    logger.warning("Angel One returned empty for %s %s — clearing session", symbol, interval)
                    disconnect()
        except Exception as e:
            logger.warning("Angel One live chart failed for %s: %s", symbol, e)

    # ── Fallback: yfinance ────────────────────────────────────────────────────
    if df is None or df.empty:
        ticker = yf.Ticker(yf_symbol)
        df = ticker.history(period=yf_period, interval=interval, prepost=is_commodity)
        if df.empty:
            return {"error": f"No data for {symbol}", "candles": []}
        df = df.reset_index()
        df.columns = [str(c).lower() for c in df.columns]

    date_col = "datetime" if "datetime" in df.columns else "date"
    candles = []
    for _, row in df.iterrows():
        ts = row[date_col]
        timestamp = int(ts.timestamp()) if hasattr(ts, "timestamp") else int(pd.Timestamp(ts).timestamp())
        o  = float(row["open"])
        h  = float(row["high"])
        lo = float(row["low"])
        c  = float(row["close"])
        # USD→INR conversion only for yfinance commodity proxies (Angel One already in INR)
        if is_commodity and not from_angel_one:
            o  = to_inr(symbol.upper(), o)
            h  = to_inr(symbol.upper(), h)
            lo = to_inr(symbol.upper(), lo)
            c  = to_inr(symbol.upper(), c)
        candles.append({
            "time":   timestamp,
            "open":   round(o,  2),
            "high":   round(h,  2),
            "low":    round(lo, 2),
            "close":  round(c,  2),
            "volume": int(row["volume"]) if "volume" in row and not pd.isna(row["volume"]) else 0,
        })
    return {"symbol": symbol, "interval": interval, "source": "angel_one" if from_angel_one else "yfinance", "candles": candles}


def get_ohlcv(symbol: str, interval: str = "5m", period: Optional[str] = None) -> dict:
    key = ("ohlcv", symbol.upper(), interval, period)
    return _cached(key, OHLCV_TTL.get(interval, 60), lambda: _fetch_ohlcv(symbol, interval, period))


# ---------------------------------------------------------------------------
# Quote  (built from daily candles: no Ticker.fast_info, no deprecation warning,
# and a single Yahoo request instead of several)
# ---------------------------------------------------------------------------
def _fetch_quote(symbol: str) -> dict:
    yf_symbol = get_yf_symbol(symbol)
    df = yf.Ticker(yf_symbol).history(period="5d", interval="1d")
    df = df.dropna(subset=["Close"])
    if len(df) < 2:
        raise ValueError(f"Not enough data for a quote on {symbol}")
    last, prev_row = df.iloc[-1], df.iloc[-2]   # today's (live) daily bar and the one before
    is_commodity = symbol.upper() in COMMODITIES

    def conv(v):
        v = float(v or 0)
        return to_inr(symbol.upper(), v) if is_commodity else round(v, 2)

    ltp = conv(last["Close"])
    prev = conv(prev_row["Close"])
    return {
        "symbol": symbol,
        "ltp": ltp,
        "open": conv(last["Open"]),
        "high": conv(last["High"]),
        "low": conv(last["Low"]),
        "prev_close": prev,
        "change": round(ltp - prev, 2),
        "change_pct": round((ltp - prev) / prev * 100, 2) if prev else 0,
    }


def get_quote(symbol: str) -> dict:
    """Never raises: returns {"symbol": ..., "error": ...} if there is no data at all."""
    try:
        return _cached(("quote", symbol.upper()), QUOTE_TTL, lambda: _fetch_quote(symbol))
    except Exception as e:
        return {"symbol": symbol, "error": str(e)}


# ---------------------------------------------------------------------------
# Async wrappers: run the blocking Yahoo calls in a worker thread so they
# don't freeze the FastAPI event loop (and every other request) while waiting.
# ---------------------------------------------------------------------------
async def get_quote_async(symbol: str) -> dict:
    return await asyncio.to_thread(get_quote, symbol)


async def get_ohlcv_async(symbol: str, interval: str = "5m", period: Optional[str] = None) -> dict:
    return await asyncio.to_thread(get_ohlcv, symbol, interval, period)


# ---------------------------------------------------------------------------
# NSE India Official MCP — daily historical data
# Endpoints: mcp.nseindia.in/bhavcopy/cm/mcp  (stocks + indices)
#            mcp.nseindia.in/cmmkt/mcp         (live quotes)
# ---------------------------------------------------------------------------
_NSE_MCP_BHAVCOPY = "https://mcp.nseindia.in/bhavcopy/cm/mcp"
_NSE_MCP_CMMKT    = "https://mcp.nseindia.in/cmmkt/mcp"
_NSE_HEADERS = {
    "Content-Type": "application/json",
    "Accept":       "application/json, text/event-stream",
    "Origin":       "https://www.nseindia.com",
    "Referer":      "https://www.nseindia.com/",
}

# Session cache: url -> (session_id_or_None, timestamp)
_nse_session_cache: dict = {}
_NSE_SESSION_TTL = 3600  # re-initialize after 1 hour


def _ensure_nse_session(client: httpx.Client, url: str) -> dict:
    """
    MCP initialization handshake (required before tools/call).
    Returns extra headers dict (Mcp-Session-Id if the server issued one).
    Result is cached for _NSE_SESSION_TTL seconds.
    """
    cached = _nse_session_cache.get(url)
    if cached and time.time() - cached[1] < _NSE_SESSION_TTL:
        return {"Mcp-Session-Id": cached[0]} if cached[0] else {}

    init_payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "algo-trader", "version": "1.0.0"},
        },
    }
    try:
        r = client.post(url, json=init_payload, headers=_NSE_HEADERS, timeout=10)
        session_id = r.headers.get("Mcp-Session-Id") or r.headers.get("mcp-session-id")
        _nse_session_cache[url] = (session_id, time.time())

        # Send initialized notification (fire-and-forget)
        notify_payload = {"jsonrpc": "2.0", "method": "notifications/initialized", "params": {}}
        extra = {"Mcp-Session-Id": session_id} if session_id else {}
        client.post(url, json=notify_payload, headers={**_NSE_HEADERS, **extra}, timeout=5)

        return extra
    except Exception as e:
        logger.debug("NSE MCP session init failed for %s: %s", url, e)
        _nse_session_cache[url] = (None, time.time())
        return {}


def _parse_sse_result(text: str) -> dict:
    """Extract the JSON-RPC result from an SSE-format response body."""
    for line in text.splitlines():
        if line.startswith("data:"):
            try:
                return json.loads(line[5:].strip())
            except Exception:
                pass
    raise ValueError("No parseable data line in SSE response")


def _nse_mcp_call(url: str, method: str, params: dict) -> dict:
    payload = {"jsonrpc": "2.0", "id": 2, "method": method, "params": params}
    with httpx.Client(timeout=20) as client:
        extra = _ensure_nse_session(client, url)
        headers = {**_NSE_HEADERS, **extra}
        r = client.post(url, json=payload, headers=headers)
        if not r.is_success:
            logger.warning("NSE MCP %s %s returned %s: %s", url, method, r.status_code, r.text[:300])
            r.raise_for_status()

        ct = r.headers.get("content-type", "")
        data = _parse_sse_result(r.text) if "text/event-stream" in ct else r.json()

        if "error" in data:
            raise ValueError(f"NSE MCP error: {data['error']}")
        return data.get("result", {})


def _nse_tool_call(url: str, tool: str, args: dict) -> dict:
    result = _nse_mcp_call(url, "tools/call", {"name": tool, "arguments": args})
    # MCP tools/call returns {"content": [{"type": "text", "text": "..."}]}
    content = result.get("content", [])
    if content and content[0].get("type") == "text":
        return json.loads(content[0]["text"])
    return result


def get_nse_index_history_daily(index_name: str, start_date: str, end_date: str) -> pd.DataFrame:
    """
    Fetch daily OHLCV for an NSE index (e.g. 'Nifty 50', 'Nifty Bank') using the
    official NSE bhavcopy MCP server. Chains calls automatically for multi-year ranges.
    Returns a DataFrame with columns: date, open, high, low, close, volume.
    Falls back silently to empty DataFrame on any error.
    """
    frames = []
    end = end_date
    start_dt = datetime.strptime(start_date, "%Y-%m-%d")

    for _ in range(24):   # max 24 chunks × 12 months = 2 years
        try:
            data = _nse_tool_call(_NSE_MCP_BHAVCOPY, "get_index_history", {
                "indexName": index_name,
                "months": 3,
                "endDate": end,
            })
        except Exception as e:
            logger.warning("NSE MCP index history error: %s", e)
            break

        rows = data.get("history", [])
        if rows:
            df_chunk = pd.DataFrame(rows)
            frames.append(df_chunk)

        next_end = data.get("next_end_date")
        if not next_end:
            break
        # stop when we've gone past our start date
        if datetime.strptime(next_end, "%Y-%m-%d") < start_dt:
            break
        end = next_end

    if not frames:
        return pd.DataFrame()

    df = pd.concat(frames, ignore_index=True)
    df = df.drop_duplicates(subset=["date"])
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").reset_index(drop=True)
    # filter to requested range
    df = df[(df["date"] >= start_date) & (df["date"] <= end_date)]

    # normalise column names
    rename = {"open": "open", "high": "high", "low": "low", "close": "close", "volume": "volume"}
    df = df.rename(columns={k: v for k, v in rename.items() if k in df.columns})
    return df


def get_nse_stock_history_daily(symbol: str, start_date: str, end_date: str) -> pd.DataFrame:
    """
    Fetch daily OHLCV for an NSE stock using the official NSE bhavcopy MCP server.
    Chains up to 8 calls (up to 2 years). Falls back silently to empty DataFrame.
    """
    frames = []
    end = end_date
    start_dt = datetime.strptime(start_date, "%Y-%m-%d")

    for _ in range(8):
        try:
            data = _nse_tool_call(_NSE_MCP_BHAVCOPY, "get_stock_history", {
                "symbol": symbol.upper(),
                "months": 3,
                "endDate": end,
            })
        except Exception as e:
            logger.warning("NSE MCP stock history error: %s", e)
            break

        rows = data.get("history", [])
        if rows:
            frames.append(pd.DataFrame(rows))

        next_end = data.get("next_end_date")
        if not next_end:
            break
        if datetime.strptime(next_end, "%Y-%m-%d") < start_dt:
            break
        end = next_end

    if not frames:
        return pd.DataFrame()

    df = pd.concat(frames, ignore_index=True)
    df = df.drop_duplicates(subset=["date"])
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").reset_index(drop=True)
    df = df[(df["date"] >= start_date) & (df["date"] <= end_date)]
    return df


def get_nse_live_quote(symbol: str) -> dict:
    """Get real-time quote from NSE cmmkt MCP. Returns {} on error."""
    try:
        is_index = symbol.upper() in INDEXES
        if is_index:
            # Map internal name to NSE live index name
            index_map = {
                "NIFTY": "NIFTY 50", "BANKNIFTY": "NIFTY BANK",
                "FINNIFTY": "NIFTY FIN SERVICE", "SENSEX": "SENSEX",
            }
            nse_name = index_map.get(symbol.upper(), symbol.upper())
            data = _nse_tool_call(_NSE_MCP_CMMKT, "cm_get_index_quote", {"indexName": nse_name})
            ltp = data.get("last") or data.get("ltp") or data.get("lastPrice")
        else:
            data = _nse_tool_call(_NSE_MCP_CMMKT, "cm_get_stock_quote", {"symbol": symbol.upper()})
            ltp = data.get("ltp") or data.get("lastPrice")

        if not ltp:
            return {}
        prev = data.get("previousClose") or data.get("preClosePrice") or ltp
        return {
            "symbol": symbol,
            "ltp": float(ltp),
            "open": float(data.get("open", ltp) or ltp),
            "high": float(data.get("high", ltp) or ltp),
            "low":  float(data.get("low",  ltp) or ltp),
            "prev_close": float(prev),
            "change":     round(float(ltp) - float(prev), 2),
            "change_pct": round((float(ltp) - float(prev)) / float(prev) * 100, 2) if prev else 0,
        }
    except Exception as e:
        logger.debug("NSE live quote failed for %s: %s", symbol, e)
        return {}


# ---------------------------------------------------------------------------
# NSE index name mapping for bhavcopy history calls
# ---------------------------------------------------------------------------
NSE_INDEX_NAMES = {
    "NIFTY":      "Nifty 50",
    "BANKNIFTY":  "Nifty Bank",
    "FINNIFTY":   "Nifty Financial Services",
    "SENSEX":     "SENSEX",
    "MIDCPNIFTY": "NIFTY Midcap Select",
}


# ---------------------------------------------------------------------------
# NSE India website – live intraday chart (cookie-based session)
# NSE India does NOT provide historical intraday data via any free public API.
# This fetches the current trading session's 1-min tick chart and resamples
# it to any interval. It is used as the primary source for today's candles;
# Yahoo Finance covers all historical chunks.
# ---------------------------------------------------------------------------
_NSE_WEB_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)
_NSE_WEB_COOKIE_TTL: float = 240.0
_nse_web_cookies_cache: dict = {}
_nse_web_cookies_ts: float = 0.0
_NSE_INDEX_CHART_NAMES = {
    "NIFTY":      "NIFTY 50",
    "BANKNIFTY":  "NIFTY BANK",
    "FINNIFTY":   "NIFTY FIN SERVICE",
    "MIDCPNIFTY": "NIFTY MIDCAP SELECT",
}


def _refresh_nse_web_cookies() -> dict:
    global _nse_web_cookies_cache, _nse_web_cookies_ts
    if time.time() - _nse_web_cookies_ts < _NSE_WEB_COOKIE_TTL:
        return _nse_web_cookies_cache
    try:
        with httpx.Client(
            timeout=10, follow_redirects=True,
            headers={"User-Agent": _NSE_WEB_UA},
        ) as c:
            c.get("https://www.nseindia.com/")
            _nse_web_cookies_cache = dict(c.cookies)
            _nse_web_cookies_ts = time.time()
            logger.debug("NSE web cookies refreshed (%d cookies)", len(_nse_web_cookies_cache))
    except Exception as e:
        logger.debug("NSE web cookie refresh failed: %s", e)
    return _nse_web_cookies_cache


def get_nse_intraday_today(symbol: str, interval: str = "15m") -> pd.DataFrame:
    """
    Fetch NSE India's live intraday chart for the current trading session.
    Returns OHLCV DataFrame with IST DatetimeIndex, resampled to `interval`.
    Returns empty DataFrame outside market hours or on any failure.
    """
    sym = symbol.upper()
    try:
        cookies = _refresh_nse_web_cookies()
        if sym in _NSE_INDEX_CHART_NAMES:
            nse_name = _NSE_INDEX_CHART_NAMES[sym].replace(" ", "%20")
            url = f"https://www.nseindia.com/api/chart-databyindex?index={nse_name}&indices=true"
        else:
            url = f"https://www.nseindia.com/api/chart-databyindex?index={sym}"

        with httpx.Client(
            timeout=12, follow_redirects=True, cookies=cookies,
            headers={
                "User-Agent":       _NSE_WEB_UA,
                "Accept":           "application/json, text/plain, */*",
                "Referer":          "https://www.nseindia.com/",
                "X-Requested-With": "XMLHttpRequest",
            },
        ) as c:
            r = c.get(url)
            r.raise_for_status()
            data = r.json()

        graph = data.get("grapthData") or data.get("graphData") or []
        if not graph:
            return pd.DataFrame()

        rows = [
            {
                "Datetime": pd.Timestamp(int(pt[0]), unit="ms", tz="UTC").tz_convert("Asia/Kolkata"),
                "Close":    float(pt[1]),
            }
            for pt in graph if len(pt) >= 2
        ]
        if not rows:
            return pd.DataFrame()

        df_tick = pd.DataFrame(rows).set_index("Datetime")
        freq_map = {
            "1m": "1min", "2m": "2min", "5m": "5min",
            "15m": "15min", "30m": "30min", "1h": "60min",
        }
        freq  = freq_map.get(interval, "15min")
        ohlcv = df_tick["Close"].resample(freq).ohlc().dropna()
        ohlcv.columns = ["Open", "High", "Low", "Close"]
        ohlcv["Volume"] = 0
        logger.info("NSE India: %d %s candles for %s (live session)", len(ohlcv), interval, sym)
        return ohlcv
    except Exception as e:
        logger.debug("NSE intraday today failed for %s: %s", sym, e)
        return pd.DataFrame()


def _yf_to_nse_sym(yf_symbol: str) -> Optional[str]:
    """Reverse-map a Yahoo Finance symbol to its NSE India symbol.
    e.g. '^NSEI' → 'NIFTY', 'RBLBANK.NS' → 'RBLBANK'
    """
    for k, v in NSE_SYMBOLS.items():
        if v == yf_symbol:
            return k
    if yf_symbol.endswith(".NS"):
        return yf_symbol[:-3]
    return None


def download_intraday_chunked(yf_symbol: str, start_date: str, end_date: str,
                              interval: str = "15m") -> pd.DataFrame:
    """
    Download historical intraday OHLCV.
    Priority: Angel One (when connected, up to 200 days for 15m) → Yahoo Finance (59-day chunks).
    """
    start     = datetime.strptime(start_date, "%Y-%m-%d")
    end       = datetime.strptime(end_date,   "%Y-%m-%d")
    yesterday = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    end = min(end, yesterday)
    if end <= start:
        return pd.DataFrame()

    # ── Primary: Angel One (official NSE data, deeper history) ───────────────
    try:
        from app.broker.angel_one import ensure_connected, get_historical_chunked, disconnect
        if ensure_connected():
            nse_sym = _yf_to_nse_sym(yf_symbol)
            if nse_sym:
                df = get_historical_chunked(nse_sym, start_date, end.strftime("%Y-%m-%d"), interval)
                if not df.empty and len(df) >= 10:
                    logger.info("Angel One intraday: %d rows for %s", len(df), nse_sym)
                    df.attrs['source'] = 'angel_one'
                    return df
                else:
                    logger.warning("Angel One intraday empty for %s — clearing session", nse_sym)
                    disconnect()
    except Exception as e:
        logger.warning("Angel One intraday attempt failed: %s", e)

    # ── Fallback: Yahoo Finance in 59-day chunks ──────────────────────────────
    # yfinance only keeps ~59 days of intraday history; cap start accordingly
    _YF_MAX = {"1m": 7, "2m": 59, "5m": 59, "15m": 59, "30m": 59, "1h": 729}
    yf_max_days = _YF_MAX.get(interval, 59)
    yf_start = max(start, datetime.now() - timedelta(days=yf_max_days))

    chunk_days = 59
    frames: list = []
    cursor = yf_start
    while cursor < end:
        chunk_end = min(cursor + timedelta(days=chunk_days), end)
        try:
            df = yf.download(
                yf_symbol,
                start=cursor.strftime("%Y-%m-%d"),
                end=chunk_end.strftime("%Y-%m-%d"),
                interval=interval,
                progress=False,
                auto_adjust=True,
                prepost=yf_symbol in ("GC=F", "SI=F", "CL=F", "NG=F"),
            )
            if not df.empty:
                frames.append(df)
        except Exception as e:
            logger.warning("Yahoo chunk failed %s→%s: %s", cursor.date(), chunk_end.date(), e)
        cursor = chunk_end

    if not frames:
        return pd.DataFrame()

    combined = pd.concat(frames)
    combined = combined[~combined.index.duplicated(keep="first")]
    combined.sort_index(inplace=True)
    combined.attrs['source'] = 'yfinance'
    return combined


def search_symbols(query: str) -> list:
    if not query:
        return []
    q = query.upper().strip()
    out: list = []
    seen: set = set()

    def _add(sym: str, t: str):
        if sym and sym not in seen:
            seen.add(sym)
            out.append({"symbol": sym, "type": t})

    # 1. Angel One scrip master (when connected) — fastest, most complete NSE universe
    try:
        from app.broker.angel_one import ensure_connected, _scrip_cache, _load_scrip_cache
        if ensure_connected():
            _load_scrip_cache()
            for sym in list(_scrip_cache.keys()):
                if q in sym.upper():
                    _add(sym, "INDEX" if sym in INDEXES else "COMMODITY" if sym in COMMODITIES else "STOCK")
                if len(out) >= 20:
                    break
    except Exception:
        pass

    if len(out) >= 10:
        # Also add commodities / indexes that match
        for sym in list(INDEXES) + list(COMMODITIES):
            if q in sym:
                _add(sym, "INDEX" if sym in INDEXES else "COMMODITY")
        return out[:20]

    # 2. NSE bhavcopy MCP — full NSE universe (~1500+ symbols)
    try:
        result = _nse_tool_call(_NSE_MCP_BHAVCOPY, "nse_lookup_symbol", {"query": q})
        tickers = result if isinstance(result, list) else result.get("symbols", [])
        rich = _nse_tool_call(_NSE_MCP_BHAVCOPY, "search_symbols", {"query": query.strip()})
        rich_symbols = [r.get("symbol", "") for r in (rich if isinstance(rich, list) else rich.get("results", []))]
        for sym in tickers + rich_symbols:
            if sym:
                _add(sym, "INDEX" if sym in INDEXES else "COMMODITY" if sym in COMMODITIES else "STOCK")
    except Exception as e:
        logger.debug("NSE MCP search failed: %s", e)

    # 3. Local hardcoded dict fallback
    for sym in NSE_SYMBOLS:
        if q in sym:
            _add(sym, "INDEX" if sym in INDEXES else "COMMODITY" if sym in COMMODITIES else "STOCK")

    # Always include matching commodities/indexes
    for sym in list(INDEXES) + list(COMMODITIES):
        if q in sym:
            _add(sym, "INDEX" if sym in INDEXES else "COMMODITY")

    return out[:20]
