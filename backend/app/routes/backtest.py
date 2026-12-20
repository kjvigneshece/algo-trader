from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database import get_db
from app.trading.backtest import run_backtest, run_custom_backtest, STRATEGIES
from app.models import BacktestResult
import json

router = APIRouter(prefix="/api/backtest", tags=["backtest"])


class BtReq(BaseModel):
    symbol: str
    strategy: str
    start_date: str
    end_date: str
    interval: str = "1d"
    initial_capital: float = 100000.0
    quantity: int = 1


class CustomBtReq(BaseModel):
    symbol: str
    strategy_description: str
    start_date: str
    end_date: str
    interval: str = "1d"
    initial_capital: float = 100000.0
    quantity: int = 1


@router.post("/run")
async def run(req: BtReq, db: AsyncSession = Depends(get_db)):
    result = run_backtest(req.symbol, req.strategy, req.start_date, req.end_date,
                          req.interval, req.initial_capital, req.quantity)
    if "error" not in result:
        db.add(BacktestResult(
            symbol=req.symbol, strategy=req.strategy,
            start_date=req.start_date, end_date=req.end_date,
            total_trades=result["total_trades"],
            winning_trades=result["winning_trades"],
            losing_trades=result["losing_trades"],
            win_rate=result["win_rate"], total_pnl=result["total_pnl"],
            max_drawdown=result["max_drawdown"],
            sharpe_ratio=result.get("sharpe_ratio"),
            params=json.dumps({"interval": req.interval, "capital": req.initial_capital}),
        ))
        await db.commit()
    return result


@router.post("/custom")
async def run_custom(req: CustomBtReq):
    result = run_custom_backtest(
        req.symbol, req.strategy_description,
        req.start_date, req.end_date,
        req.interval, req.initial_capital, req.quantity,
    )
    return result


@router.get("/strategies")
async def strategies():
    return [{"key": k, "name": v} for k, v in STRATEGIES.items()]


@router.get("/history")
async def history(db: AsyncSession = Depends(get_db)):
    r = await db.execute(
        select(BacktestResult).order_by(BacktestResult.created_at.desc()).limit(20)
    )
    return [
        {
            "id": x.id, "symbol": x.symbol, "strategy": x.strategy,
            "start_date": x.start_date, "end_date": x.end_date,
            "total_trades": x.total_trades, "win_rate": x.win_rate,
            "total_pnl": x.total_pnl, "max_drawdown": x.max_drawdown,
            "sharpe_ratio": x.sharpe_ratio,
            "created_at": x.created_at.isoformat() if x.created_at else None,
        }
        for x in r.scalars().all()
    ]
