from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional

router = APIRouter(prefix="/api/algo", tags=["algo"])


class AlgoStartRequest(BaseModel):
    symbol: str
    mode: str = "paper"
    broker: str = "paper"  # "paper", "angel_one", "zerodha"
    interval: str = "5m"
    quantity: int = 1
    min_confidence: int = 65
    validity: str = "DAY"
    zerodha_symbol: Optional[str] = None
    angel_one_symbol: Optional[str] = None


class ZerodhaConnectRequest(BaseModel):
    api_key: str
    api_secret: str
    access_token: Optional[str] = None


class ZerodhaCallbackRequest(BaseModel):
    request_token: str


@router.post("/start")
async def start_algo(req: AlgoStartRequest):
    from app.trading.algo_engine import start_algo as _start
    config = req.model_dump()
    return await _start(req.symbol.upper(), config)


@router.post("/stop/{symbol}")
async def stop_algo(symbol: str, mode: Optional[str] = None):
    from app.trading.algo_engine import stop_algo as _stop
    return await _stop(symbol.upper(), mode)


@router.get("/status")
async def get_status():
    from app.trading.algo_engine import get_all_status
    return {"sessions": get_all_status()}


@router.post("/zerodha/connect")
async def zerodha_connect(req: ZerodhaConnectRequest):
    from app.trading.zerodha import configure, is_connected
    configure(req.api_key, req.api_secret, req.access_token)
    return {"connected": is_connected(), "access_token_set": bool(req.access_token)}


@router.get("/zerodha/login-url")
async def zerodha_login_url():
    from app.trading.zerodha import get_login_url
    url = get_login_url()
    if not url:
        return {"error": "API key not configured or kiteconnect not installed"}
    return {"login_url": url}


@router.post("/zerodha/callback")
async def zerodha_callback(req: ZerodhaCallbackRequest):
    from app.trading.zerodha import set_access_token_from_request_token
    try:
        token = set_access_token_from_request_token(req.request_token)
        return {"access_token": token, "connected": True}
    except Exception as e:
        return {"error": str(e)}


@router.get("/zerodha/status")
async def zerodha_status():
    from app.trading.zerodha import get_status
    return get_status()


# ── Angel One routes ──────────────────────────────────────────────────────────

class AngelOneConnectRequest(BaseModel):
    api_key: str
    client_id: str
    password: str
    totp_secret: str


@router.post("/angelone/connect")
async def angelone_connect(req: AngelOneConnectRequest):
    from app.broker.angel_one import configure, connect
    configure(req.api_key, req.client_id, req.password, req.totp_secret)
    return connect()


@router.get("/angelone/status")
async def angelone_status():
    from app.broker.angel_one import get_status
    return get_status()


@router.get("/angelone/diagnose")
async def angelone_diagnose():
    """Step-by-step Angel One connectivity and data fetch diagnosis."""
    import sqlite3, os
    from datetime import datetime, timedelta

    steps = {}

    # Resolve DB path the same way angel_one.py does
    broker_dir = os.path.join(os.path.dirname(__file__), "..", "broker")
    db_path = os.path.abspath(os.path.join(broker_dir, "..", "..", "algo_trader.db"))
    if not os.path.exists(db_path):
        db_path = "algo_trader.db"
    steps["db_path"] = db_path
    steps["db_exists"] = os.path.exists(db_path)

    def _get(key):
        try:
            con = sqlite3.connect(db_path)
            row = con.execute("SELECT value FROM app_settings WHERE key=?", (key,)).fetchone()
            con.close()
            return bool(row and row[0] and row[0].strip())
        except Exception as e:
            return str(e)

    steps["db_api_key"]     = _get("cfg_angel_api_key")
    steps["db_client_id"]   = _get("cfg_angel_client_id")
    steps["db_password"]    = _get("cfg_angel_password")
    steps["db_totp_secret"] = _get("cfg_angel_totp_secret")

    # 2. Try ensure_connected
    from app.broker.angel_one import ensure_connected, is_connected, get_historical_chunked, _AVAILABLE
    steps["smartapi_installed"] = _AVAILABLE
    try:
        connected = await __import__('asyncio').to_thread(ensure_connected)
        steps["ensure_connected"] = connected
    except Exception as e:
        steps["ensure_connected"] = f"ERROR: {e}"
        connected = False

    steps["is_connected_after"] = is_connected()

    # 3. Try fetching NIFTY candles
    if connected:
        try:
            end   = datetime.now().strftime("%Y-%m-%d")
            start = (datetime.now() - timedelta(days=5)).strftime("%Y-%m-%d")
            df = await __import__('asyncio').to_thread(
                get_historical_chunked, "NIFTY", start, end, "15m"
            )
            steps["nifty_15m_rows"] = len(df)
            steps["nifty_15m_empty"] = df.empty
            if not df.empty:
                steps["nifty_15m_sample"] = str(df.index[-1])
        except Exception as e:
            steps["nifty_15m_error"] = str(e)

    return steps


@router.post("/angelone/disconnect")
async def angelone_disconnect():
    from app.broker.angel_one import disconnect
    disconnect()
    return {"disconnected": True}
