import requests
import logging
from typing import Optional

logger = logging.getLogger(__name__)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "application/json",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.nseindia.com/",
}


def get_nse_session() -> requests.Session:
    s = requests.Session()
    s.headers.update(HEADERS)
    try:
        s.get("https://www.nseindia.com", timeout=10)
    except Exception:
        pass
    return s


def get_options_chain(symbol: str, expiry: Optional[str] = None) -> dict:
    s = get_nse_session()
    is_index = symbol.upper() in {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "SENSEX"}
    url = (
        f"https://www.nseindia.com/api/option-chain-indices?symbol={symbol.upper()}"
        if is_index
        else f"https://www.nseindia.com/api/option-chain-equities?symbol={symbol.upper()}"
    )
    try:
        resp = s.get(url, timeout=15)
        resp.raise_for_status()
        data = resp.json()
    except Exception as e:
        logger.warning(f"NSE options chain failed for {symbol}: {e}")
        return {"error": str(e), "chain": [], "expiry_dates": []}

    records = data.get("records", {})
    expiry_dates = records.get("expiryDates", [])
    target_expiry = expiry or (expiry_dates[0] if expiry_dates else None)

    chain = []
    for item in records.get("data", []):
        if target_expiry and item.get("expiryDate") != target_expiry:
            continue
        strike = item.get("strikePrice", 0)
        ce = item.get("CE", {})
        pe = item.get("PE", {})
        chain.append({
            "strike": strike,
            "expiry": item.get("expiryDate"),
            "ce": {"oi": ce.get("openInterest", 0), "change_oi": ce.get("changeinOpenInterest", 0),
                   "volume": ce.get("totalTradedVolume", 0), "iv": ce.get("impliedVolatility", 0),
                   "ltp": ce.get("lastPrice", 0)},
            "pe": {"oi": pe.get("openInterest", 0), "change_oi": pe.get("changeinOpenInterest", 0),
                   "volume": pe.get("totalTradedVolume", 0), "iv": pe.get("impliedVolatility", 0),
                   "ltp": pe.get("lastPrice", 0)},
        })

    return {
        "symbol": symbol,
        "underlying": records.get("underlyingValue", 0),
        "expiry_dates": expiry_dates,
        "selected_expiry": target_expiry,
        "chain": chain,
    }
