from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from typing import Optional
from app.database import get_db
import app.trading.paper_engine as engine

router = APIRouter(prefix="/api/trade", tags=["trading"])

class OrderReq(BaseModel):
    symbol: str
    instrument_type: str
    side: str
    quantity: int
    entry_price: float
    target_price: Optional[float] = None
    sl_price: Optional[float] = None
    notes: Optional[str] = None
    order_type: str = 'MARKET'
    current_price: Optional[float] = None
    validity: str = 'DAY'

class CloseReq(BaseModel):
    exit_price: float

class EditOrderReq(BaseModel):
    entry_price: Optional[float] = None
    target_price: Optional[float] = None
    sl_price: Optional[float] = None
    current_market_price: Optional[float] = None

@router.post("/order")
async def place(req: OrderReq, db: AsyncSession = Depends(get_db)):
    return await engine.place_order(db, req.symbol, req.instrument_type, req.side, req.quantity,
                                     req.entry_price, req.target_price, req.sl_price, req.notes,
                                     req.order_type, req.current_price, req.validity)

@router.patch("/order/{oid}")
async def edit(oid: int, req: EditOrderReq, db: AsyncSession = Depends(get_db)):
    r = await engine.edit_order(db, oid, req.entry_price, req.target_price, req.sl_price,
                                 req.current_market_price)
    if "error" in r: raise HTTPException(400, r["error"])
    return r

@router.put("/order/{oid}/close")
async def close(oid: int, req: CloseReq, db: AsyncSession = Depends(get_db)):
    r = await engine.close_order(db, oid, req.exit_price)
    if "error" in r: raise HTTPException(400, r["error"])
    return r

@router.delete("/order/{oid}")
async def cancel(oid: int, db: AsyncSession = Depends(get_db)):
    r = await engine.cancel_order(db, oid)
    if "error" in r: raise HTTPException(400, r["error"])
    return r

@router.get("/orders/open")
async def open_orders(db: AsyncSession = Depends(get_db)):
    return await engine.get_open_orders(db)

@router.get("/orders/range")
async def orders_by_range(from_date: str, to_date: str, db: AsyncSession = Depends(get_db)):
    return await engine.get_orders_by_range(db, from_date, to_date)

@router.get("/orders/today")
async def today(db: AsyncSession = Depends(get_db)):
    return await engine.get_todays_orders(db)

@router.get("/pnl")
async def pnl(db: AsyncSession = Depends(get_db)):
    return await engine.get_pnl_summary(db)

@router.post("/check-sl-target")
async def check_sl(symbol: str, current_price: float, db: AsyncSession = Depends(get_db)):
    return await engine.check_sl_target(db, symbol, current_price)
