import asyncio
import logging
from datetime import datetime, timezone, timedelta
from functools import partial

logger = logging.getLogger(__name__)

IST = timezone(timedelta(hours=5, minutes=30))

POLL_SECONDS = {
    "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600,
}

# Sessions keyed by "{SYMBOL}_{mode}" e.g. "NIFTY_paper" or "NIFTY_live"
_sessions: dict = {}


def _session_key(symbol: str, mode: str) -> str:
    return f"{symbol}_{mode}"


def _log(key: str, msg: str):
    if key not in _sessions:
        return
    ts = datetime.now(IST).strftime("%H:%M:%S")
    _sessions[key]["log"].append(f"[{ts}] {msg}")
    _sessions[key]["log"] = _sessions[key]["log"][-20:]


def _direction_opposes_position(direction: str, position_instrument: str) -> bool:
    if direction == "CE" and position_instrument == "PE":
        return True
    if direction == "PE" and position_instrument == "CE":
        return True
    return False


async def _close_all_positions(db, symbol: str, current_price: float, reason: str, key: str):
    from app.trading.paper_engine import close_order, cancel_order, get_open_positions_for_symbol
    positions = await get_open_positions_for_symbol(db, symbol)
    for pos in positions:
        if pos["status"] == "OPEN":
            await close_order(db, pos["id"], current_price)
            _log(key, f"Closed {pos['instrument_type']} position @ {current_price} [{reason}]")
        elif pos["status"] == "PENDING":
            await cancel_order(db, pos["id"])
            _log(key, f"Cancelled pending {pos['instrument_type']} order [{reason}]")


async def _run_cycle(symbol: str, config: dict, key: str):
    from app.broker.data_feed import get_ohlcv_async, get_quote
    from app.analysis.indicators import compute_indicators
    from app.analysis.patterns import detect_patterns
    from app.analysis.ai_engine import analyze_with_groq
    from app.database import AsyncSessionLocal
    from app.trading.paper_engine import place_order, get_open_positions_for_symbol

    interval = config.get("interval", "5m")
    quantity = config.get("quantity", 1)
    min_confidence = config.get("min_confidence", 65)
    validity_cfg = config.get("validity", "DAY")

    trend_tf_map = {"1m": "1h", "5m": "1h", "15m": "1h", "30m": "1h", "1h": "1d", "1d": "1d"}
    trend_interval = trend_tf_map.get(interval, "1h")

    try:
        fetch_trend = trend_interval != interval
        tasks = [get_ohlcv_async(symbol, interval)]
        if fetch_trend:
            tasks.append(get_ohlcv_async(symbol, trend_interval))
        fetched = await asyncio.gather(*tasks)

        ohlcv = fetched[0]
        ohlcv_trend = fetched[1] if fetch_trend else fetched[0]

        if "error" in ohlcv:
            _log(key, f"Data error: {ohlcv['error']}")
            return

        candles = ohlcv.get("candles", [])
        candles_trend = ohlcv_trend.get("candles", [])

        quote = get_quote(symbol)
        price = quote.get("ltp") or (candles[-1]["close"] if candles else 0)

        loop = asyncio.get_event_loop()
        indicators = await loop.run_in_executor(None, compute_indicators, candles)
        patterns = await loop.run_in_executor(None, detect_patterns, candles)

        trend_context = None
        trend_patterns = []
        if fetch_trend and candles_trend:
            ind_t = await loop.run_in_executor(None, compute_indicators, candles_trend)
            trend_patterns = await loop.run_in_executor(None, detect_patterns, candles_trend)
            if ind_t:
                trend_context = {
                    "interval": trend_interval,
                    "rsi": ind_t.get("rsi"),
                    "price_above_ema20": ind_t.get("price_above_ema20"),
                    "price_above_ema50": ind_t.get("price_above_ema50"),
                    "macd_crossover": ind_t.get("macd_crossover"),
                    "macd_crossunder": ind_t.get("macd_crossunder"),
                    "macd": ind_t.get("macd"),
                }

        all_patterns = patterns + [
            {**p, "name": f"{p['name']} [{trend_interval.upper()}]"}
            for p in trend_patterns[:3]
        ]

        suggestion = await loop.run_in_executor(
            None,
            partial(analyze_with_groq, symbol, price, interval, indicators, all_patterns, candles, trend_context, "standard")
        )

        confidence = suggestion.get("confidence", 0)
        direction = suggestion.get("direction", "")
        entry = suggestion.get("entry", price)
        target = suggestion.get("target", 0)
        sl = suggestion.get("stop_loss", 0)
        source = suggestion.get("source", "rule_based")

        if key in _sessions:
            _sessions[key]["last_signal"] = {
                "direction": direction,
                "confidence": confidence,
                "time": datetime.now(IST).strftime("%H:%M:%S"),
                "source": source,
            }

        _log(key, f"Signal: {direction} conf={confidence}% src={source}")
        try:
            from app.events import publish
            publish("algo", {"sessions": get_all_status()})
        except Exception:
            pass

        # Check existing positions and act on trend reversals
        async with AsyncSessionLocal() as db:
            existing = await get_open_positions_for_symbol(db, symbol)

            if existing:
                open_pos = [p for p in existing if p["status"] == "OPEN"]
                for pos in open_pos:
                    pos_instrument = pos.get("instrument_type", "")
                    if direction and confidence >= min_confidence and _direction_opposes_position(direction, pos_instrument):
                        _log(key, f"Trend reversal: {pos_instrument} → {direction} (conf={confidence}%)")
                        await _close_all_positions(db, symbol, price, f"TREND_REVERSAL_{direction}", key)
                        existing = []
                        break
                else:
                    if existing:
                        _log(key, f"Holding {len(existing)} position(s), signal: {direction} {confidence}%")
                        return

            mode   = config.get("mode", "paper")
            broker = config.get("broker", "paper")

            if confidence < min_confidence:
                _log(key, f"Skipped: confidence {confidence}% < threshold {min_confidence}%")
                return

            if not direction:
                _log(key, "Skipped: no direction from AI")
                return

            if validity_cfg == "auto":
                trend = suggestion.get("trend", "NEUTRAL")
                validity = "CNC" if (confidence >= 75 and trend in ("BULLISH", "BEARISH")) else "DAY"
            else:
                validity = validity_cfg

            side = "BUY" if direction == "CE" else "SELL"

            # Live execution via Angel One
            if mode == "live" and broker == "angel_one":
                from app.broker.angel_one import ensure_connected, place_order as ao_place
                if ensure_connected():
                    ao_result = ao_place(
                        symbol=symbol,
                        transaction_type=side,
                        quantity=config.get("quantity", 1),
                        product_type="INTRADAY",
                    )
                    if ao_result.get("success"):
                        if key in _sessions:
                            _sessions[key]["last_order"] = {
                                "direction": direction,
                                "entry": price,
                                "time": datetime.now(IST).strftime("%H:%M:%S"),
                                "mode": "live-angelone",
                            }
                        _log(key, f"[LIVE-ANGELONE] {side} {quantity}x {symbol} @ {price} order_id={ao_result.get('order_id')}")
                        try:
                            from app.events import publish
                            publish("positions", {"action": "new_order", "symbol": symbol})
                            publish("algo", {"sessions": get_all_status()})
                        except Exception:
                            pass
                        return
                    else:
                        err_msg = ao_result.get('error', 'Unknown error')
                        if key in _sessions:
                            _sessions[key]["last_error"] = err_msg
                        _log(key, f"[ANGELONE-ERROR] {err_msg} — falling back to paper")
                else:
                    _log(key, "[ANGELONE] Not connected — running as paper")

            result = await place_order(
                db, symbol, direction, side, quantity,
                entry, target, sl,
                notes=f"Algo [{source}] conf={confidence}%",
                order_type="MARKET",
                current_price=price,
                validity=validity,
            )
            if key in _sessions:
                _sessions[key]["last_order"] = {
                    "direction": direction,
                    "entry": price,
                    "time": datetime.now(IST).strftime("%H:%M:%S"),
                    "mode": "paper",
                }
            _log(key, f"Paper order: {side} {quantity}x {symbol} @ {price} validity={validity}")
            try:
                from app.events import publish
                publish("positions", {"action": "new_order", "symbol": symbol})
                publish("algo", {"sessions": get_all_status()})
            except Exception:
                pass

    except asyncio.CancelledError:
        raise
    except Exception as e:
        logger.exception("Algo cycle error for %s", symbol)
        _log(key, f"Error: {e}")


async def _run_algo(symbol: str, config: dict, key: str):
    interval = config.get("interval", "5m")
    poll_secs = POLL_SECONDS.get(interval, 300)
    mode   = config.get("mode", "paper")
    broker = config.get("broker", "paper")
    mode_label = f"live-{broker}" if mode == "live" else "paper"
    _log(key, f"Algo started: {mode_label} | interval={interval} poll={poll_secs}s")
    try:
        while True:
            await _run_cycle(symbol, config, key)
            await asyncio.sleep(poll_secs)
    except asyncio.CancelledError:
        _log(key, "Algo stopped")


async def start_algo(symbol: str, config: dict) -> dict:
    mode   = config.get("mode", "paper")
    broker = config.get("broker", "paper")
    key    = _session_key(symbol, mode)

    # Stop existing session for this symbol+mode only (not other modes)
    if key in _sessions:
        task = _sessions[key].get("task")
        if task and not task.done():
            task.cancel()
            try:
                await asyncio.wait_for(asyncio.shield(task), timeout=2)
            except (asyncio.CancelledError, asyncio.TimeoutError):
                pass

    _sessions[key] = {
        "symbol": symbol,
        "task": None,
        "config": config,
        "last_signal": None,
        "last_order": None,
        "last_error": None,
        "log": [],
        "running": True,
    }
    task = asyncio.create_task(_run_algo(symbol, config, key))
    _sessions[key]["task"] = task
    try:
        from app.events import publish
        publish("algo", {"sessions": get_all_status()})
    except Exception:
        pass
    return {"status": "started", "symbol": symbol, "mode": f"live-{broker}" if mode == "live" else "paper", "session_key": key}


async def stop_algo(symbol: str, mode: str | None = None) -> dict:
    if mode:
        # Stop specific mode for this symbol
        key = _session_key(symbol, mode)
        keys_to_stop = [key] if key in _sessions else []
    else:
        # Stop all sessions for this symbol
        keys_to_stop = [k for k in list(_sessions.keys()) if _sessions[k].get("symbol") == symbol]

    if not keys_to_stop:
        return {"status": "not_running", "symbol": symbol}

    for key in keys_to_stop:
        task = _sessions[key].get("task")
        if task and not task.done():
            task.cancel()
            try:
                await asyncio.wait_for(asyncio.shield(task), timeout=2)
            except (asyncio.CancelledError, asyncio.TimeoutError):
                pass
        _sessions.pop(key, None)

    try:
        from app.events import publish
        publish("algo", {"sessions": get_all_status()})
    except Exception:
        pass
    return {"status": "stopped", "symbol": symbol, "stopped_sessions": keys_to_stop}


def get_all_status() -> list:
    result = []
    for key, s in _sessions.items():
        task = s.get("task")
        running = bool(task and not task.done())
        cfg = s.get("config", {})
        symbol = s.get("symbol", key.split("_")[0])
        result.append({
            "session_key": key,
            "symbol": symbol,
            "mode": cfg.get("mode", "paper"),
            "broker": cfg.get("broker", "paper"),
            "running": running,
            "interval": cfg.get("interval", "5m"),
            "quantity": cfg.get("quantity", 1),
            "min_confidence": cfg.get("min_confidence", 65),
            "validity": cfg.get("validity", "DAY"),
            "last_signal": s.get("last_signal"),
            "last_order": s.get("last_order"),
            "last_error": s.get("last_error"),
            "log": s.get("log", [])[-5:],
        })
    return result
