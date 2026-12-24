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
async def stop_algo(symbol: str):
    from app.trading.algo_engine import stop_algo as _stop
    return await _stop(symbol.upper())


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


@router.post("/angelone/disconnect")
async def angelone_disconnect():
    from app.broker.angel_one import disconnect
    disconnect()
    return {"disconnected": True}
