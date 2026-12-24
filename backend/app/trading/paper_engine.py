from datetime import datetime, timezone, timedelta
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.models import PaperOrder, OrderSide, OrderStatus

IST = timezone(timedelta(hours=5, minutes=30))


async def execute_pending_orders(db, symbol: str, current_price: float) -> List[dict]:
    r = await db.execute(
        select(PaperOrder).where(PaperOrder.symbol == symbol, PaperOrder.status == OrderStatus.PENDING)
    )
    activated = []
    for order in r.scalars().all():
        triggered = False
        placed = order.placed_at_price
        limit  = order.entry_price

        # Use placed_at_price to know which direction to watch.
        # If it's missing or zero (order placed before this column existed), fall back
        # to current_price so we still derive the correct direction at trigger time.
        ref = placed if (placed is not None and placed > 0) else current_price

        if order.side == OrderSide.BUY:
            if ref >= limit:
                triggered = current_price <= limit   # price was above → wait for dip
            else:
                triggered = current_price >= limit   # price was below → wait for breakout

        elif order.side == OrderSide.SELL:
            if ref <= limit:
                triggered = current_price >= limit   # price was below → wait for rally
            else:
                triggered = current_price <= limit   # price was above → wait for breakdown

        if triggered:
            order.status = OrderStatus.OPEN
            await db.commit()
            await db.refresh(order)
            activated.append(_to_dict(order))
    return activated


async def place_order(db, symbol, instrument_type, side, quantity, entry_price,
                       target_price=None, sl_price=None, notes=None,
                       order_type='MARKET', current_price=None, validity='DAY') -> dict:
    if order_type == 'MARKET':
        actual_entry = current_price if current_price else entry_price
        status = OrderStatus.OPEN
        placed_at = None
    else:
        actual_entry = entry_price
        status = OrderStatus.PENDING
        placed_at = current_price  # remember market price at placement for direction logic
    order = PaperOrder(symbol=symbol, instrument_type=instrument_type, side=OrderSide(side),
                        quantity=quantity, entry_price=actual_entry, target_price=target_price,
                        sl_price=sl_price, notes=notes, status=status, order_type=order_type,
                        validity=validity, placed_at_price=placed_at)
    db.add(order)
    await db.commit()
    await db.refresh(order)
    return _to_dict(order)


async def expire_day_orders(db, symbol: str, current_price: float) -> List[dict]:
    """Auto-cancel PENDING and auto-close OPEN DAY orders after 15:30 IST on weekdays."""
    now_ist = datetime.now(IST)
    if now_ist.weekday() >= 5:
        return []
    market_close = now_ist.replace(hour=15, minute=30, second=0, microsecond=0)
    if now_ist <= market_close:
        return []

    result = []

    r = await db.execute(
        select(PaperOrder).where(
            PaperOrder.symbol == symbol,
            PaperOrder.status == OrderStatus.PENDING,
            PaperOrder.validity == 'DAY',
        )
    )
    for order in r.scalars().all():
        order.status = OrderStatus.CANCELLED
        order.closed_at = datetime.now(timezone.utc)
        await db.commit()
        d = _to_dict(order)
        d["trigger"] = "DAY_EXPIRED"
        result.append(d)

    r = await db.execute(
        select(PaperOrder).where(
            PaperOrder.symbol == symbol,
            PaperOrder.status == OrderStatus.OPEN,
            PaperOrder.validity == 'DAY',
        )
    )
    for order in r.scalars().all():
        order.exit_price = current_price
        order.pnl = round((current_price - order.entry_price) * order.quantity, 2) \
            if order.side == OrderSide.BUY \
            else round((order.entry_price - current_price) * order.quantity, 2)
        order.status = OrderStatus.COMPLETE
        order.closed_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(order)
        d = _to_dict(order)
        d["trigger"] = "DAY_EXPIRED"
        result.append(d)

    return result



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
    if not order or order.status not in (OrderStatus.OPEN, OrderStatus.PENDING):
        return {"error": "Order not found or cannot be cancelled"}
    order.status = OrderStatus.CANCELLED
    await db.commit()
    return _to_dict(order)


async def edit_order(db, order_id, entry_price=None, target_price=None, sl_price=None,
                     current_market_price=None) -> dict:
    """Modify a PENDING limit order. Updates placed_at_price to current market so direction logic stays valid."""
    r = await db.execute(select(PaperOrder).where(PaperOrder.id == order_id))
    order = r.scalar_one_or_none()
    if not order or order.status != OrderStatus.PENDING:
        return {"error": "Only PENDING orders can be modified"}
    if entry_price is not None:
        order.entry_price = entry_price
        # Refresh placed_at_price so the new limit price direction is evaluated correctly
        if current_market_price is not None:
            order.placed_at_price = current_market_price
    if target_price is not None:
        order.target_price = target_price
    if sl_price is not None:
        order.sl_price = sl_price
    await db.commit()
    await db.refresh(order)
    return _to_dict(order)


async def get_open_positions_for_symbol(db, symbol: str) -> List[dict]:
    r = await db.execute(
        select(PaperOrder).where(
            PaperOrder.symbol == symbol,
            PaperOrder.status.in_([OrderStatus.OPEN, OrderStatus.PENDING])
        )
    )
    return [_to_dict(o) for o in r.scalars().all()]


async def get_open_orders(db) -> List[dict]:
    r = await db.execute(
        select(PaperOrder)
        .where(PaperOrder.status.in_([OrderStatus.OPEN, OrderStatus.PENDING]))
        .order_by(PaperOrder.created_at.desc())
    )
    return [_to_dict(o) for o in r.scalars().all()]


async def get_todays_orders(db) -> List[dict]:
    today = datetime.now(timezone.utc).date()
    cutoff = datetime(today.year, today.month, today.day, tzinfo=timezone.utc)
    r = await db.execute(select(PaperOrder).where(PaperOrder.created_at >= cutoff).order_by(PaperOrder.created_at.desc()))
    return [_to_dict(o) for o in r.scalars().all()]


async def get_orders_by_range(db, from_date: str, to_date: str) -> List[dict]:
    r = await db.execute(
        select(PaperOrder)
        .where(
            func.date(PaperOrder.created_at) >= from_date,
            func.date(PaperOrder.created_at) <= to_date,
        )
        .order_by(PaperOrder.created_at.desc())
    )
    return [_to_dict(o) for o in r.scalars().all()]


async def get_pnl_summary(db) -> dict:
    orders = await get_todays_orders(db)
    closed = [o for o in orders if o["status"] == "COMPLETE"]
    realized = sum(o["pnl"] or 0 for o in closed)
    winners = [o for o in closed if (o["pnl"] or 0) > 0]
    return {"realized_pnl": round(realized, 2), "open_positions": len([o for o in orders if o["status"] == "OPEN"]),
            "total_trades": len(closed), "winning_trades": len(winners), "losing_trades": len(closed) - len(winners)}


async def check_sl_target(db, symbol, current_price) -> List[dict]:
    activated = await execute_pending_orders(db, symbol, current_price)
    result = [{"trigger": "LIMIT_EXECUTED", **a} for a in activated]
    expired = await expire_day_orders(db, symbol, current_price)
    result.extend(expired)
    r = await db.execute(select(PaperOrder).where(PaperOrder.symbol == symbol, PaperOrder.status == OrderStatus.OPEN))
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
            result.append(closed)
    return result


def _to_dict(o: PaperOrder) -> dict:
    return {"id": o.id, "symbol": o.symbol, "instrument_type": o.instrument_type,
            "side": o.side.value, "quantity": o.quantity, "entry_price": o.entry_price,
            "exit_price": o.exit_price, "target_price": o.target_price, "sl_price": o.sl_price,
            "status": o.status.value,
            "order_type": getattr(o, 'order_type', 'MARKET') or 'MARKET',
            "validity": getattr(o, 'validity', 'DAY') or 'DAY',
            "placed_at_price": getattr(o, 'placed_at_price', None),
            "pnl": o.pnl, "notes": o.notes,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "closed_at": o.closed_at.isoformat() if o.closed_at else None}
