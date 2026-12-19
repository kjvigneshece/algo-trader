from fastapi import APIRouter, Query
from app.broker.data_feed import get_ohlcv, get_quote, search_symbols
from app.broker.options_chain import get_options_chain

router = APIRouter(prefix="/api/market", tags=["market"])

@router.get("/ohlcv/{symbol}")
async def ohlcv(symbol: str, interval: str = Query("5m")):
    return get_ohlcv(symbol, interval)

@router.get("/quote/{symbol}")
async def quote(symbol: str):
    return get_quote(symbol)

@router.get("/search")
async def search(q: str = Query("")):
    return search_symbols(q)

@router.get("/options/{symbol}")
async def options(symbol: str, expiry: str = Query(None)):
    return get_options_chain(symbol, expiry)
