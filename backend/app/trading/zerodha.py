import asyncio
import logging

logger = logging.getLogger(__name__)

try:
    from kiteconnect import KiteConnect
    _kite_available = True
except ImportError:
    _kite_available = False
    logger.warning("kiteconnect not installed; live trading unavailable")

_creds: dict = {"api_key": None, "api_secret": None, "access_token": None}
_kite = None


def configure(api_key: str, api_secret: str, access_token: str = None):
    global _kite
    _creds["api_key"] = api_key
    _creds["api_secret"] = api_secret
    _creds["access_token"] = access_token
    if _kite_available and api_key:
        _kite = KiteConnect(api_key=api_key)
        if access_token:
            _kite.set_access_token(access_token)


def is_connected() -> bool:
    return bool(_creds.get("api_key") and _creds.get("access_token"))


def get_login_url() -> str:
    if not _kite_available:
        return ""
    if not _creds.get("api_key"):
        return ""
    kite = KiteConnect(api_key=_creds["api_key"])
    return kite.login_url()


def set_access_token_from_request_token(request_token: str) -> str:
    global _kite
    if not _kite_available:
        raise RuntimeError("kiteconnect not installed")
    if not _creds.get("api_key") or not _creds.get("api_secret"):
        raise RuntimeError("API key/secret not configured")
    kite = KiteConnect(api_key=_creds["api_key"])
    data = kite.generate_session(request_token, api_secret=_creds["api_secret"])
    access_token = data["access_token"]
    _creds["access_token"] = access_token
    _kite = kite
    _kite.set_access_token(access_token)
    return access_token


async def place_live_order(symbol: str, direction: str, quantity: int,
                            validity: str, tradingsymbol: str = None) -> dict:
    if not _kite_available:
        raise RuntimeError("kiteconnect not installed")
    if not is_connected():
        raise RuntimeError("Zerodha not connected - set access token first")

    ts = tradingsymbol or symbol
    is_options = any(x in ts.upper() for x in ("CE", "PE", "FUT"))
    exchange = "NFO" if is_options else "NSE"

    transaction_type = "BUY" if direction == "CE" else "SELL"

    if validity == "DAY":
        product = "MIS"
    elif validity == "CNC":
        product = "CNC"
    else:
        product = "NRML"

    def _place():
        return _kite.place_order(
            variety=_kite.VARIETY_REGULAR,
            exchange=exchange,
            tradingsymbol=ts,
            transaction_type=transaction_type,
            quantity=quantity,
            product=product,
            order_type=_kite.ORDER_TYPE_MARKET,
            validity=_kite.VALIDITY_DAY,
        )

    loop = asyncio.get_event_loop()
    order_id = await loop.run_in_executor(None, _place)
    return {"order_id": order_id, "symbol": ts, "direction": direction,
            "quantity": quantity, "product": product, "exchange": exchange}


def get_status() -> dict:
    return {
        "api_key_configured": bool(_creds.get("api_key")),
        "access_token_configured": bool(_creds.get("access_token")),
        "connected": is_connected(),
        "kite_available": _kite_available,
    }
