import logging
import os
import threading
from datetime import datetime, timedelta
from typing import Optional

import pandas as pd

logger = logging.getLogger(__name__)

try:
    import pyotp
    from SmartApi import SmartConnect
    _AVAILABLE = True
except ImportError:
    _AVAILABLE = False
    logger.warning("smartapi-python or pyotp not installed. Angel One disabled.")

_creds: dict = {"api_key": None, "client_id": None, "password": None, "totp_secret": None}
_session: dict = {"auth_token": None, "feed_token": None, "connected_at": None}
_sc = None  # SmartConnect instance

ANGEL_INTERVAL_MAP = {
    "1m": "ONE_MINUTE", "3m": "THREE_MINUTE", "5m": "FIVE_MINUTE",
    "10m": "TEN_MINUTE", "15m": "FIFTEEN_MINUTE", "30m": "THIRTY_MINUTE",
    "1h": "ONE_HOUR", "1d": "ONE_DAY",
}

# Hardcoded tokens for NSE indices
NSE_INDEX_TOKENS = {
    "NIFTY":      ("99926000", "NSE"),
    "BANKNIFTY":  ("99926009", "NSE"),
    "FINNIFTY":   ("99926037", "NSE"),
    "MIDCPNIFTY": ("99926044", "NSE"),
    "SENSEX":     ("1",        "BSE"),
}

# Scrip master cache: NSE symbol → (token, exchange)
_scrip_cache: dict = {}
_scrip_cache_date: str = ""


def configure(api_key: str, client_id: str, password: str, totp_secret: str):
    _creds.update({"api_key": api_key, "client_id": client_id,
                   "password": password, "totp_secret": totp_secret})


def is_connected() -> bool:
    if not _session.get("auth_token"):
        return False
    # Treat token as expired after 23 hours (Angel One JWTs last ~24h)
    connected_at = _session.get("connected_at")
    if connected_at:
        try:
            age = datetime.now() - datetime.fromisoformat(connected_at)
            if age > timedelta(hours=23):
                logger.info("Angel One token expired (age=%s), clearing session", age)
                _session.update({"auth_token": None, "feed_token": None, "connected_at": None})
                return False
        except Exception:
            pass
    return True


def _load_creds_from_db() -> bool:
    """Load Angel One credentials from app_settings DB into _creds.
    Falls back to environment variables (AO_API_KEY etc.) if DB is empty —
    this survives Render redeploys which wipe the SQLite DB."""
    import sqlite3
    # Use absolute path so it works regardless of CWD (Render, local dev, etc.)
    db_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "algo_trader.db")
    if not os.path.exists(db_path):
        db_path = "algo_trader.db"
    def _get(key: str) -> str:
        try:
            con = sqlite3.connect(db_path)
            row = con.execute("SELECT value FROM app_settings WHERE key=?", (key,)).fetchone()
            con.close()
            return (row[0] or "").strip() if row else ""
        except Exception:
            return ""
    api_key     = _get("cfg_angel_api_key")     or os.environ.get("AO_API_KEY", "")
    client_id   = _get("cfg_angel_client_id")   or os.environ.get("AO_CLIENT_ID", "")
    password    = _get("cfg_angel_password")     or os.environ.get("AO_PASSWORD", "")
    totp_secret = _get("cfg_angel_totp_secret")  or os.environ.get("AO_TOTP_SECRET", "")
    if all([api_key, client_id, password, totp_secret]):
        _creds.update({"api_key": api_key, "client_id": client_id,
                       "password": password, "totp_secret": totp_secret})
        return True
    logger.warning("Angel One creds not found in DB (path=%s)", db_path)
    return False


_last_connect_attempt: float = 0.0
_CONNECT_COOLDOWN = 60.0          # wait at least 60s between reconnects
_connect_lock = threading.Lock()  # only one thread reconnects at a time


def ensure_connected() -> bool:
    """Return True if connected; auto-reconnect from DB credentials if not.
    Uses a lock so concurrent callers don't all fire connect() simultaneously."""
    global _last_connect_attempt
    if is_connected():
        return True
    # Fast path: if another thread is already reconnecting, wait for it then
    # check again rather than trying to connect ourselves.
    if not _connect_lock.acquire(blocking=True, timeout=10):
        return is_connected()   # lock timed out — just report current state
    try:
        # Re-check inside the lock (another thread may have connected already)
        if is_connected():
            return True
        import time
        if time.time() - _last_connect_attempt < _CONNECT_COOLDOWN:
            return False   # don't burn another TOTP code within cooldown window
        if not _load_creds_from_db():
            return False
        _last_connect_attempt = time.time()
        result = connect()
        return result.get("success", False)
    finally:
        _connect_lock.release()


def connect() -> dict:
    global _sc
    if not _AVAILABLE:
        return {"success": False, "error": "smartapi-python / pyotp not installed on server"}
    if not all(_creds.values()):
        return {"success": False, "error": "Credentials not fully configured"}
    try:
        totp_code = pyotp.TOTP(_creds["totp_secret"]).now()
        sc = SmartConnect(api_key=_creds["api_key"])
        data = sc.generateSession(_creds["client_id"], _creds["password"], totp_code)
        if not data.get("status"):
            return {"success": False, "error": data.get("message", "Login failed")}
        _session["auth_token"] = data["data"]["jwtToken"]
        _session["feed_token"] = sc.getfeedToken()
        _session["connected_at"] = datetime.now().isoformat()
        _sc = sc
        logger.info("Angel One connected for %s", _creds["client_id"])
        try:
            from app.events import publish_threadsafe
            publish_threadsafe("angel_status", {"connected": True, "client_id": _creds["client_id"]})
        except Exception:
            pass
        return {"success": True, "client_id": _creds["client_id"],
                "connected_at": _session["connected_at"]}
    except Exception as e:
        logger.error("Angel One connect error: %s", e)
        return {"success": False, "error": str(e)}


def disconnect():
    global _sc
    try:
        if _sc:
            _sc.terminateSession(_creds.get("client_id", ""))
    except Exception:
        pass
    _session.update({"auth_token": None, "feed_token": None, "connected_at": None})
    _sc = None
    try:
        from app.events import publish_threadsafe
        publish_threadsafe("angel_status", {"connected": False, "client_id": _creds.get("client_id")})
    except Exception:
        pass


def get_status() -> dict:
    return {
        "connected": is_connected(),
        "client_id": _creds.get("client_id"),
        "connected_at": _session.get("connected_at"),
        "available": _AVAILABLE,
    }


def _get_sc():
    global _sc
    if not is_connected():
        connect()
    return _sc


def _load_scrip_cache():
    global _scrip_cache, _scrip_cache_date
    today = datetime.now().strftime("%Y-%m-%d")
    if _scrip_cache_date == today and _scrip_cache:
        return
    try:
        import httpx
        url = "https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json"
        with httpx.Client(timeout=30) as c:
            r = c.get(url)
            r.raise_for_status()
            data = r.json()
        nse_eq = 0
        nfo_fut = 0
        for item in data:
            sym = item.get("symbol", "")
            seg = item.get("exch_seg", "")
            if seg == "NSE" and sym.endswith("-EQ"):
                _scrip_cache[sym[:-3]] = (item["token"], "NSE")
                nse_eq += 1
            # Load current-month futures: "NIFTYFUT", "BANKNIFTYFUT" etc.
            elif seg == "NFO" and item.get("instrumenttype") == "FUTSTK":
                base = item.get("name", "")
                if base and f"{base}FUT" not in _scrip_cache:
                    _scrip_cache[f"{base}FUT"] = (item["token"], "NFO")
                    nfo_fut += 1
            elif seg == "NFO" and item.get("instrumenttype") == "FUTIDX":
                base = item.get("name", "")
                if base and f"{base}FUT" not in _scrip_cache:
                    _scrip_cache[f"{base}FUT"] = (item["token"], "NFO")
                    nfo_fut += 1
        _scrip_cache_date = today
        logger.info("Angel One scrip master loaded: %d NSE-EQ, %d NFO futures", nse_eq, nfo_fut)
    except Exception as e:
        logger.warning("Angel One scrip master load failed: %s", e)


def get_symbol_token(symbol: str) -> Optional[tuple]:
    sym = symbol.upper()
    if sym in NSE_INDEX_TOKENS:
        return NSE_INDEX_TOKENS[sym]
    _load_scrip_cache()
    return _scrip_cache.get(sym)


def get_historical_candles(symbol: str, interval: str,
                            from_date: str, to_date: str) -> pd.DataFrame:
    """
    Fetch historical OHLCV candles from Angel One.
    from_date / to_date: "YYYY-MM-DD HH:MM"
    Limits: 15m → 200 days, 5m → 100 days, 1d → unlimited.
    Returns empty DataFrame on any error (rate-limit or auth).
    Sets _session auth_token to None on auth errors so the next call reconnects.
    """
    token_info = get_symbol_token(symbol)
    if not token_info:
        logger.warning("Angel One: no token for %s", symbol)
        return pd.DataFrame()
    symboltoken, exchange = token_info
    angel_interval = ANGEL_INTERVAL_MAP.get(interval, "FIFTEEN_MINUTE")
    sc = _get_sc()
    if not sc:
        return pd.DataFrame()
    try:
        resp = sc.getCandleData({
            "exchange": exchange,
            "symboltoken": symboltoken,
            "interval": angel_interval,
            "fromdate": from_date,
            "todate": to_date,
        })
        if not resp.get("status") or not resp.get("data"):
            msg = resp.get("message", "")
            logger.warning("Angel One getCandleData empty for %s: %s", symbol, msg)
            # Only clear session on actual auth errors, not rate limits
            if any(w in msg.lower() for w in ("token", "unauthori", "session", "expired", "invalid")):
                logger.warning("Angel One auth error — clearing session for reconnect")
                _session.update({"auth_token": None, "feed_token": None, "connected_at": None})
            return pd.DataFrame()
        df = pd.DataFrame(resp["data"], columns=["Datetime", "Open", "High", "Low", "Close", "Volume"])
        dt = pd.to_datetime(df["Datetime"])
        if dt.dt.tz is None:
            df["Datetime"] = dt.dt.tz_localize("Asia/Kolkata")
        else:
            df["Datetime"] = dt.dt.tz_convert("Asia/Kolkata")
        df = df.set_index("Datetime")
        logger.info("Angel One: %d %s candles for %s", len(df), interval, symbol)
        return df
    except Exception as e:
        err = str(e).lower()
        if "rate" in err or "access denied" in err:
            # Rate limit: session is still valid, just slow down
            logger.warning("Angel One rate limit for %s — keeping session, will retry later", symbol)
        elif any(w in err for w in ("token", "unauthori", "session", "expired", "invalid")):
            logger.warning("Angel One auth error in exception — clearing session for reconnect")
            _session.update({"auth_token": None, "feed_token": None, "connected_at": None})
        else:
            logger.warning("Angel One historical error for %s: %s", symbol, e)
        return pd.DataFrame()


MCX_SYMBOLS = {"GOLD", "SILVER", "CRUDEOIL", "NATURALGAS", "COPPER", "ZINC", "LEAD",
               "NICKEL", "ALUMINIUM", "CRUDEOILM", "SILVERM", "GOLDM", "GOLDPETAL"}


def get_historical_chunked(symbol: str, start_date: str, end_date: str,
                            interval: str = "15m") -> pd.DataFrame:
    """Download Angel One candles in chunks per interval limits."""
    import time
    if not ensure_connected():
        return pd.DataFrame()
    limit_days = {
        "1m": 30, "3m": 60, "5m": 100, "10m": 100,
        "15m": 200, "30m": 200, "1h": 400, "1d": 3650,
    }
    chunk = limit_days.get(interval, 60)
    start = datetime.strptime(start_date, "%Y-%m-%d")
    end   = datetime.strptime(end_date,   "%Y-%m-%d")

    frames: list = []
    cursor = start
    while cursor < end:
        chunk_end = min(cursor + timedelta(days=chunk), end)
        df = get_historical_candles(
            symbol, interval,
            cursor.strftime("%Y-%m-%d 00:00"),
            chunk_end.strftime("%Y-%m-%d 23:59"),
        )
        if not df.empty:
            frames.append(df)
        cursor = chunk_end
        # Respect Angel One rate limits between chunk calls
        if cursor < end:
            time.sleep(0.4)
    if not frames:
        return pd.DataFrame()
    combined = pd.concat(frames)
    combined = combined[~combined.index.duplicated(keep="first")]
    combined.sort_index(inplace=True)
    return combined


def place_order(symbol: str, transaction_type: str, quantity: int,
                order_type: str = "MARKET", price: float = 0,
                product_type: str = "INTRADAY") -> dict:
    """Place a live order via Angel One. Returns {"success": True, "order_id": ...}."""
    sym = symbol.upper()

    # Indices (NIFTY, BANKNIFTY etc.) are not directly tradeable as equity.
    # Use NIFTYFUT, BANKNIFTYFUT, or the specific options contract symbol instead.
    if sym in NSE_INDEX_TOKENS:
        return {
            "success": False,
            "error": (
                f"{sym} is a spot index — cannot place equity order. "
                f"Use {sym}FUT for futures, or switch to paper mode."
            ),
        }

    token_info = get_symbol_token(sym)
    if not token_info:
        return {"success": False, "error": f"No Angel One token for {sym}"}
    symboltoken, exchange = token_info
    # Futures on NFO keep their symbol as-is; equities on NSE get -EQ suffix
    trading_symbol = sym if exchange == "NFO" else f"{sym}-EQ"
    sc = _get_sc()
    if not sc:
        return {"success": False, "error": "Not connected to Angel One"}
    try:
        order_id = sc.placeOrder({
            "variety": "NORMAL",
            "tradingsymbol": trading_symbol,
            "symboltoken": symboltoken,
            "transactiontype": transaction_type.upper(),
            "exchange": exchange,
            "ordertype": order_type,
            "producttype": product_type,
            "duration": "DAY",
            "price": str(price),
            "squareoff": "0",
            "stoploss": "0",
            "quantity": str(quantity),
        })
        logger.info("Angel One order: %s %s x%d → %s", transaction_type, sym, quantity, order_id)
        return {"success": True, "order_id": order_id}
    except Exception as e:
        logger.error("Angel One place_order error: %s", e)
        return {"success": False, "error": str(e)}
