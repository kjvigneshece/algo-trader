from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models import PaperOrder, OrderSide, OrderStatus


async def place_order(db, symbol, instrument_type, side, quantity, entry_price,
                       target_price=None, sl_price=None, notes=None) -> dict:
    order = PaperOrder(symbol=symbol, instrument_type=instrument_type, side=OrderSide(side),
                        quantity=quantity, entry_price=entry_price, target_price=target_price,
                        sl_price=sl_price, notes=notes, status=OrderStatus.OPEN)
    db.add(order)
    await db.commit()
    await db.refresh(order)
    return _to_dict(order)


async def close_order(db, order_id, exit_price) -> dict:
    r = await db.execute(select(PaperOrder).where(PaperOrder.id == order_id))
    order = r.scalar_one_or_none()
    if not order or order.status != OrderStatus.OPEN:
        return {"error": "Order not found or already closed"}
    order.exit_price = exit_price
    order.pnl = round((exit_price - order.entry_price) * order.quantity, 2) if order.side == OrderSide.BUY \
        else round((order.entry_price - exit_price) * order.quantity, 2)
    order.status = OrderStatus.COMPLETE
    order.closed_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(order)
    return _to_dict(order)


async def cancel_order(db, order_id) -> dict:
    r = await db.execute(select(PaperOrder).where(PaperOrder.id == order_id))
    order = r.scalar_one_or_none()
    if not order or order.status != OrderStatus.OPEN:
        return {"error": "Order not found or not open"}
    order.status = OrderStatus.CANCELLED
    await db.commit()
    return _to_dict(order)


async def get_open_orders(db) -> List[dict]:
    r = await db.execute(select(PaperOrder).where(PaperOrder.status == OrderStatus.OPEN).order_by(PaperOrder.created_at.desc()))
    return [_to_dict(o) for o in r.scalars().all()]


async def get_todays_orders(db) -> List[dict]:
    today = datetime.now(timezone.utc).date()
    cutoff = datetime(today.year, today.month, today.day, tzinfo=timezone.utc)
    r = await db.execute(select(PaperOrder).where(PaperOrder.created_at >= cutoff).order_by(PaperOrder.created_at.desc()))
    return [_to_dict(o) for o in r.scalars().all()]


async def get_orders_by_range(db, from_date: str, to_date: str) -> List[dict]:
    # Use naive datetimes — SQLite stores func.now() without tz info
    from_dt = datetime(int(from_date[:4]), int(from_date[5:7]), int(from_date[8:10]))
    to_dt   = datetime(int(to_date[:4]),   int(to_date[5:7]),   int(to_date[8:10]), 23, 59, 59)
    r = await db.execute(
        select(PaperOrder)
        .where(PaperOrder.created_at >= from_dt, PaperOrder.created_at <= to_dt)
        .order_by(PaperOrder.created_at.desc())
    )
    return [_to_dict(o) for o in r.scalars().all()]


async def get_pnl_summary(db) -> dict:
    orders = await get_todays_orders(db)
    closed = [o for o in orders if o["status"] == "COMPLETE"]
    realized = sum(o["pnl"] or 0 for o in closed)
    winners = [o for o in closed if (o["pnl"] or 0) > 0]
    return {"realized_pnl": round(realized, 2), "open_positions": len([o for o in orders if o["status"]=="OPEN"]),
            "total_trades": len(closed), "winning_trades": len(winners), "losing_trades": len(closed)-len(winners)}


async def check_sl_target(db, symbol, current_price) -> List[dict]:
    r = await db.execute(select(PaperOrder).where(PaperOrder.symbol == symbol, PaperOrder.status == OrderStatus.OPEN))
    triggered = []
    for order in r.scalars().all():
        reason = None
        if order.side == OrderSide.BUY:
            if order.target_price and current_price >= order.target_price: reason = "TARGET_HIT"
            elif order.sl_price and current_price <= order.sl_price: reason = "SL_HIT"
        else:
            if order.target_price and current_price <= order.target_price: reason = "TARGET_HIT"
            elif order.sl_price and current_price >= order.sl_price: reason = "SL_HIT"
        if reason:
            closed = await close_order(db, order.id, current_price)
            closed["trigger"] = reason
            triggered.append(closed)
    return triggered


def _to_dict(o: PaperOrder) -> dict:
    return {"id": o.id, "symbol": o.symbol, "instrument_type": o.instrument_type,
            "side": o.side.value, "quantity": o.quantity, "entry_price": o.entry_price,
            "exit_price": o.exit_price, "target_price": o.target_price, "sl_price": o.sl_price,
            "status": o.status.value, "pnl": o.pnl, "notes": o.notes,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "closed_at": o.closed_at.isoformat() if o.closed_at else None}
