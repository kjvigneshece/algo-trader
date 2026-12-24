from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/api/algo", tags=["algo"])


class AlgoStartRequest(BaseModel):
    symbol: str
    interval: str = "5m"
    quantity: int = 1
    min_confidence: int = 65
    validity: str = "DAY"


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
