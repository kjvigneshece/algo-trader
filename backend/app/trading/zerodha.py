"""
Zerodha Kite Connect wrapper.
Credentials are held in memory — configure via /api/algo/zerodha/connect.
Live order execution is not yet enabled; this module only manages credentials.
"""
try:
    from kiteconnect import KiteConnect
    _KITE_AVAILABLE = True
except ImportError:
    _KITE_AVAILABLE = False

_state: dict = {"api_key": None, "api_secret": None, "access_token": None, "kite": None}


def configure(api_key: str, api_secret: str, access_token: str | None = None):
    _state["api_key"] = api_key
    _state["api_secret"] = api_secret
    _state["access_token"] = access_token
    if _KITE_AVAILABLE and api_key:
        kite = KiteConnect(api_key=api_key)
        if access_token:
            kite.set_access_token(access_token)
        _state["kite"] = kite


def is_connected() -> bool:
    return bool(_KITE_AVAILABLE and _state.get("kite") and _state.get("access_token"))


def get_login_url() -> str | None:
    if not _KITE_AVAILABLE or not _state.get("kite"):
        return None
    return _state["kite"].login_url()


def set_access_token_from_request_token(request_token: str) -> str:
    kite = _state.get("kite")
    if not kite or not _state.get("api_secret"):
        raise RuntimeError("Kite not configured")
    data = kite.generate_session(request_token, api_secret=_state["api_secret"])
    access_token = data["access_token"]
    kite.set_access_token(access_token)
    _state["access_token"] = access_token
    return access_token


def get_status() -> dict:
    return {
        "connected": is_connected(),
        "kite_available": _KITE_AVAILABLE,
        "api_key_set": bool(_state.get("api_key")),
        "access_token_set": bool(_state.get("access_token")),
    }
