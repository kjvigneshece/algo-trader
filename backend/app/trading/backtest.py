import json
import logging
import os

import numpy as np
import pandas as pd
import yfinance as yf

from app.broker.data_feed import get_yf_symbol, download_intraday_chunked, \
    get_nse_index_history_daily, get_nse_stock_history_daily, NSE_INDEX_NAMES, \
    get_nse_intraday_today, INDEXES
from app.config import settings

logger = logging.getLogger(__name__)

STRATEGIES = {
    "orb_15min":    "15-Min Opening Range Breakout",
    "rsi_oversold":   "RSI Oversold/Overbought",
    "macd_crossover": "MACD Crossover",
    "ema_crossover":  "EMA 20/50 Crossover",
    "bb_breakout":    "Bollinger Band Breakout",
    "vwap_crossover": "VWAP Crossover",
    "ema_9_21":       "EMA 9/21 Crossover",
    "rsi_macd":       "RSI + MACD Combined",
    "stochastic":     "Stochastic Crossover",
    "supertrend":     "Supertrend (ATR)",
    "adx_trend":      "ADX Trend Filter",
}

# ─── Data fetcher: NSE MCP first, yfinance fallback ──────────────────────────

def _fetch_daily(symbol: str, start_date: str, end_date: str) -> pd.DataFrame:
    """
    Fetch daily OHLCV. Tries NSE bhavcopy MCP first (official NSE data),
    falls back to yfinance if NSE MCP returns no data.
    """
    nse_index_name = NSE_INDEX_NAMES.get(symbol.upper())
    if nse_index_name:
        df = get_nse_index_history_daily(nse_index_name, start_date, end_date)
    else:
        df = get_nse_stock_history_daily(symbol.upper(), start_date, end_date)

    if not df.empty and len(df) >= 10:
        df.columns = [c.lower() for c in df.columns]
        logger.info("Using NSE MCP data for %s (%d rows)", symbol, len(df))
        return df

    logger.info("NSE MCP empty for %s, falling back to yfinance", symbol)
    yf_sym = get_yf_symbol(symbol)
    df = yf.download(yf_sym, start=start_date, end=end_date,
                     interval="1d", progress=False, auto_adjust=True)
    if df.empty:
        return df
    df.columns = [c[0].lower() if isinstance(c, tuple) else c.lower() for c in df.columns]
    return df.reset_index()


# ─── Helpers ────────────────────────────────────────────────────────────────

def _supertrend_dir(high: pd.Series, low: pd.Series, close: pd.Series,
                    period: int = 10, multiplier: float = 3.0) -> pd.Series:
    n = len(close)
    hl2 = (high.values + low.values) / 2

    tr = np.zeros(n)
    cv = close.values
    hv = high.values
    lv = low.values
    for i in range(1, n):
        tr[i] = max(hv[i] - lv[i], abs(hv[i] - cv[i - 1]), abs(lv[i] - cv[i - 1]))
    tr[0] = hv[0] - lv[0]
    atr = pd.Series(tr).rolling(period).mean().values

    upper = hl2 + multiplier * atr
    lower = hl2 - multiplier * atr

    fu = upper.copy()
    fl = lower.copy()
    direction = np.ones(n)

    for i in range(1, n):
        if np.isnan(atr[i]):
            direction[i] = direction[i - 1]
            continue
        fu[i] = min(upper[i], fu[i - 1]) if cv[i - 1] <= fu[i - 1] else upper[i]
        fl[i] = max(lower[i], fl[i - 1]) if cv[i - 1] >= fl[i - 1] else lower[i]
        if cv[i] > fu[i]:
            direction[i] = 1
        elif cv[i] < fl[i]:
            direction[i] = -1
        else:
            direction[i] = direction[i - 1]

    return pd.Series(direction, index=close.index)


def _adx_dmi(high: pd.Series, low: pd.Series, close: pd.Series,
             period: int = 14):
    plus_dm  = high.diff().clip(lower=0)
    minus_dm = (-low.diff()).clip(lower=0)
    plus_dm  = plus_dm.where(plus_dm > minus_dm, 0)
    minus_dm = minus_dm.where(minus_dm > plus_dm, 0)

    tr = pd.concat([high - low,
                    (high - close.shift()).abs(),
                    (low  - close.shift()).abs()], axis=1).max(axis=1)
    atr       = tr.ewm(alpha=1 / period, adjust=False).mean()
    plus_di   = 100 * plus_dm.ewm(alpha=1 / period, adjust=False).mean() / atr
    minus_di  = 100 * minus_dm.ewm(alpha=1 / period, adjust=False).mean() / atr
    dx        = 100 * (plus_di - minus_di).abs() / (plus_di + minus_di + 1e-9)
    adx       = dx.ewm(alpha=1 / period, adjust=False).mean()
    return adx, plus_di, minus_di


def _compute_indicators_full(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    close  = df["close"].squeeze()
    high   = df["high"].squeeze()
    low    = df["low"].squeeze()
    volume = df["volume"].squeeze()

    # RSI
    delta = close.diff()
    gain  = delta.where(delta > 0, 0).rolling(14).mean()
    loss  = (-delta.where(delta < 0, 0)).rolling(14).mean()
    df["rsi"] = 100 - (100 / (1 + gain / loss.replace(0, np.nan)))

    # MACD
    ema12 = close.ewm(span=12).mean()
    ema26 = close.ewm(span=26).mean()
    df["macd"]        = ema12 - ema26
    df["macd_signal"] = df["macd"].ewm(span=9).mean()

    # EMAs
    df["ema9"]   = close.ewm(span=9).mean()
    df["ema20"]  = close.ewm(span=20).mean()
    df["ema21"]  = close.ewm(span=21).mean()
    df["ema50"]  = close.ewm(span=50).mean()
    df["ema200"] = close.ewm(span=200).mean()

    # Bollinger Bands
    sma20       = close.rolling(20).mean()
    std20       = close.rolling(20).std()
    df["bb_upper"] = sma20 + 2 * std20
    df["bb_mid"]   = sma20
    df["bb_lower"] = sma20 - 2 * std20

    # VWAP (cumulative; approximate for multi-day)
    typical    = (high + low + close) / 3
    df["vwap"] = (typical * volume).cumsum() / (volume.cumsum() + 1e-9)

    # ATR
    tr = pd.concat([high - low,
                    (high - close.shift()).abs(),
                    (low  - close.shift()).abs()], axis=1).max(axis=1)
    df["atr"] = tr.rolling(14).mean()

    # Stochastic (14,3,3)
    low_min  = low.rolling(14).min()
    high_max = high.rolling(14).max()
    raw_k    = 100 * (close - low_min) / (high_max - low_min + 1e-9)
    df["stoch_k"] = raw_k.rolling(3).mean()
    df["stoch_d"] = df["stoch_k"].rolling(3).mean()

    # ADX / DMI
    df["adx"], df["plus_di"], df["minus_di"] = _adx_dmi(high, low, close)

    # Supertrend direction (1 = bullish, -1 = bearish)
    df["supertrend_dir"] = _supertrend_dir(high, low, close)

    return df


def _eval_conditions(row: dict, conditions: list, logic: str = "AND") -> bool:
    if not conditions:
        return False
    results = []
    for c in conditions:
        try:
            left  = row.get(str(c["left"]),  float("nan"))
            right_raw = c["right"]
            right = row.get(str(right_raw), right_raw) if isinstance(right_raw, str) else right_raw
            left, right = float(left), float(right)
            op = c["op"]
            if   op == "<":  results.append(left <  right)
            elif op == ">":  results.append(left >  right)
            elif op == "<=": results.append(left <= right)
            elif op == ">=": results.append(left >= right)
            elif op == "==": results.append(abs(left - right) < 1e-9)
            else:            results.append(False)
        except (TypeError, ValueError, KeyError):
            results.append(False)
    return any(results) if logic == "OR" else all(results)


CUSTOM_SYSTEM = """You are a quantitative strategy analyst for Indian markets.
Convert a trading strategy description into structured buy/sell conditions
using the available indicator column names.
Respond ONLY with valid JSON — no other text."""

CUSTOM_PROMPT = """Convert this strategy into structured buy/sell conditions.

Strategy:
{description}

Available column names (use EXACT spelling as "left" or "right"):
  Prices     : close, open, high, low
  Momentum   : rsi (0-100), stoch_k (0-100), stoch_d (0-100)
  Trend      : ema9, ema20, ema21, ema50, ema200, macd, macd_signal
               adx (0-100, strength), plus_di, minus_di, supertrend_dir (1=bull -1=bear)
  Volatility : bb_upper, bb_mid, bb_lower, atr, vwap

Operators: <  >  <=  >=  ==
"right" can be a number OR a column name string.

Respond with ONLY this JSON:
{{
  "strategy_name": "<2-4 word name>",
  "buy_conditions":  [{{"left":"<col>","op":"<op>","right":<val_or_col>}}],
  "buy_logic":  "AND" or "OR",
  "sell_conditions": [{{"left":"<col>","op":"<op>","right":<val_or_col>}}],
  "sell_logic": "AND" or "OR",
  "explanation": "<2 sentences explaining buy and sell triggers>"
}}"""


def _groq_parse_strategy(description: str) -> dict:
    import sqlite3
    def _get_setting(key: str) -> str:
        try:
            con = sqlite3.connect("algo_trader.db")
            row = con.execute("SELECT value FROM app_settings WHERE key=?", (key,)).fetchone()
            con.close()
            return row[0] if row else ""
        except Exception:
            return ""
    groq_key = _get_setting("cfg_groq_api_key") or os.getenv("GROQ_API_KEY", "")
    model    = _get_setting("cfg_groq_model") or "openai/gpt-oss-120b"
    if not groq_key:
        raise ValueError(
            "AI custom strategy requires a Groq API key. "
            "Add it in Settings → Groq AI or set GROQ_API_KEY in Render environment variables."
        )
    from groq import Groq
    client = Groq(api_key=groq_key)
    resp   = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": CUSTOM_SYSTEM},
            {"role": "user",   "content": CUSTOM_PROMPT.format(description=description)},
        ],
        temperature=0.1,
        max_tokens=600,
        response_format={"type": "json_object"},
    )
    raw = resp.choices[0].message.content or ""
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1].lstrip("json").strip()
    return json.loads(raw)


# ─── Simulation engine (shared) ─────────────────────────────────────────────

def _row_ts(df: pd.DataFrame, idx: int) -> int:
    """Return unix timestamp for row idx, handling daily and intraday df layouts.
    Naive timestamps that have a time component are assumed to be IST (Angel One data).
    """
    from datetime import timezone, timedelta
    _IST = timezone(timedelta(hours=5, minutes=30))
    row = df.iloc[idx]
    for col in ("date", "datetime", "Datetime", "Date"):
        if col in df.columns:
            try:
                val = row[col]
                ts = pd.Timestamp(val)
                if ts.tzinfo is None and (ts.hour > 0 or ts.minute > 0):
                    # Has a time component but no timezone → Angel One IST data on UTC server
                    ts = ts.tz_localize(_IST)
                return int(ts.timestamp())
            except Exception:
                pass
    ix = df.index[idx]
    try:
        ts = pd.Timestamp(ix)
        if ts.tzinfo is None and (ts.hour > 0 or ts.minute > 0):
            ts = ts.tz_localize(_IST)
        return int(ts.timestamp())
    except Exception:
        return 0


_MCX_BACKTEST = {"GOLD", "SILVER", "CRUDEOIL", "NATURALGAS", "COPPER", "ZINC",
                 "LEAD", "NICKEL", "ALUMINIUM", "CRUDEOILM", "SILVERM", "GOLDM"}


def _is_intraday_df(df: pd.DataFrame) -> bool:
    if len(df) < 2:
        return False
    t0, t1 = _row_ts(df, 0), _row_ts(df, 1)
    return bool(t0 and t1 and (t1 - t0) < 86400)


def _build_candles(df: pd.DataFrame, symbol: str = "") -> list:
    out = []
    for idx in range(len(df)):
        ts = _row_ts(df, idx)
        if not ts:
            continue
        row = df.iloc[idx]
        try:
            out.append({
                "time":  ts,
                "open":  round(float(row["open"]),  2),
                "high":  round(float(row["high"]),  2),
                "low":   round(float(row["low"]),   2),
                "close": round(float(row["close"]), 2),
            })
        except Exception:
            pass
    return out

def _simulate(df: pd.DataFrame, sig: pd.Series, strategy_label: str,
              symbol: str, start_date: str, end_date: str,
              initial_capital: float, qty: int) -> dict:
    from datetime import timezone, timedelta, datetime as _dt
    _IST = timezone(timedelta(hours=5, minutes=30))

    is_intraday = _is_intraday_df(df)
    # Pre-compute IST date per candle for EOD detection
    candle_dates = []
    if is_intraday:
        for i in range(len(df)):
            ts = _row_ts(df, i)
            candle_dates.append(_dt.fromtimestamp(ts, tz=_IST).date() if ts else None)

    close = df["close"].squeeze()
    trades, pos, ep, capital = [], 0, 0.0, initial_capital
    equity = [{"date": str(df.iloc[0].get("date", df.index[0]) if "date" in df.columns else df.index[0]),
               "equity": initial_capital}]

    for idx in range(len(df)):
        s  = sig.iloc[idx]
        cp = float(close.iloc[idx])
        dt = str(df.iloc[idx].get("date", df.index[idx]) if "date" in df.columns else df.index[idx])
        ts = _row_ts(df, idx)

        # ── EOD force-exit for intraday: close position at last candle of each day ──
        if is_intraday:
            is_last = (
                idx == len(df) - 1 or
                (candle_dates[idx] is not None and
                 candle_dates[idx + 1] is not None and
                 candle_dates[idx] != candle_dates[idx + 1])
            )
            if is_last:
                if pos != 0:
                    pnl = (cp - ep) * pos if pos > 0 else (ep - cp) * abs(pos)
                    capital += pnl
                    trades[-1].update({"exit": cp, "pnl": round(pnl, 2),
                                       "date_exit": dt, "time_exit": ts, "exit_reason": "EOD"})
                    pos = 0
                    equity.append({"date": dt, "equity": round(capital, 2)})
                continue  # no new entries on last candle of day

        if s == 1 and pos == 0:
            pos, ep = qty, cp
            trades.append({"type": "BUY", "price": cp, "date": dt, "time_entry": ts})
        elif s == -1 and pos > 0:
            pnl = (cp - ep) * pos
            capital += pnl
            trades[-1].update({"exit": cp, "pnl": round(pnl, 2), "date_exit": dt, "time_exit": ts})
            pos = 0
            equity.append({"date": dt, "equity": round(capital, 2)})
        elif s == -1 and pos == 0:
            pos, ep = -qty, cp
            trades.append({"type": "SELL", "price": cp, "date": dt, "time_entry": ts})
        elif s == 1 and pos < 0:
            pnl = (ep - cp) * abs(pos)
            capital += pnl
            trades[-1].update({"exit": cp, "pnl": round(pnl, 2), "date_exit": dt, "time_exit": ts})
            pos = 0
            equity.append({"date": dt, "equity": round(capital, 2)})

    done = [t for t in trades if "pnl" in t]
    if not done:
        return {"error": "No completed trades — try a wider date range or different strategy"}

    pnls    = [t["pnl"] for t in done]
    winners = [p for p in pnls if p > 0]
    losers  = [p for p in pnls if p <= 0]
    eq_vals = [e["equity"] for e in equity]
    peak, max_dd = initial_capital, 0.0
    for eq in eq_vals:
        if eq > peak: peak = eq
        dd = (peak - eq) / peak * 100
        if dd > max_dd: max_dd = dd
    ps     = pd.Series(pnls)
    sharpe = float(ps.mean() / ps.std() * np.sqrt(252)) if ps.std() > 0 else 0.0

    return {
        "symbol": symbol, "strategy": strategy_label,
        "start_date": start_date, "end_date": end_date,
        "initial_capital": initial_capital,
        "final_capital":   round(capital, 2),
        "total_pnl":       round(capital - initial_capital, 2),
        "total_trades":    len(done),
        "winning_trades":  len(winners),
        "losing_trades":   len(losers),
        "win_rate":        round(len(winners) / len(done) * 100, 1),
        "avg_win":         round(float(np.mean(winners)), 2) if winners else 0,
        "avg_loss":        round(float(np.mean(losers)),  2) if losers  else 0,
        "max_drawdown":    round(max_dd, 2),
        "sharpe_ratio":    round(sharpe, 2),
        "equity_curve":    equity,
        "trades":          done[:50],
        "candles":         _build_candles(df, symbol)[-3000:],
        "source":          df.attrs.get("source", "yfinance"),
    }


# ─── Opening Range Breakout ──────────────────────────────────────────────────

def _run_orb(symbol: str, start_date: str, end_date: str,
             initial_capital: float = 100000.0, qty: int = 1) -> dict:
    """
    15-min Opening Range Breakout strategy:
    - Opening range = first 15-min candle (9:15-9:30)
    - BUY trigger  = OR High + 10;  entry SL = entry - 20
    - SELL trigger = OR Low  - 10;  entry SL = entry + 20
    - Trailing SL activates at +40 profit, then trails 10 pts per 10 pts of gain
    - Exit only when trailing SL is hit or end-of-day; no fixed target
    - One trade per day, no position averaging
    """
    yf_sym = get_yf_symbol(symbol)
    df = download_intraday_chunked(yf_sym, start_date, end_date, interval="15m")
    if df.empty or len(df) < 10:
        return {"error": f"Insufficient 15-min data for {symbol}. NSE India does not provide historical intraday data; Yahoo Finance may not have intraday history that far back — try the last 1-2 months."}

    df.columns = [c[0].lower() if isinstance(c, tuple) else c.lower() for c in df.columns]
    df = df.reset_index()

    dt_col = "datetime" if "datetime" in df.columns else df.columns[0]
    df[dt_col] = pd.to_datetime(df[dt_col])
    df["_date"] = df[dt_col].dt.date

    trades: list = []
    capital = initial_capital
    equity = [{"date": str(df["_date"].iloc[0]), "equity": initial_capital}]

    for day, grp in df.groupby("_date"):
        grp = grp.reset_index(drop=True)
        if len(grp) < 2:
            continue

        or_high = float(grp["high"].iloc[0])
        or_low  = float(grp["low"].iloc[0])
        buy_trigger  = or_high + 30
        sell_trigger = or_low  - 30

        in_trade: str | None = None
        entry_price = sl = 0.0

        for i in range(1, len(grp)):
            bar   = grp.iloc[i]
            hi    = float(bar["high"])
            lo    = float(bar["low"])
            close = float(bar["close"])
            dt_s  = str(day)
            bar_ts = int(pd.Timestamp(bar[dt_col]).timestamp()) if dt_col in grp.columns else 0

            if in_trade is None:
                if hi >= buy_trigger:
                    in_trade    = "BUY"
                    entry_price = buy_trigger
                    sl          = entry_price - 20
                    trades.append({"type": "BUY", "price": entry_price, "date": dt_s, "time_entry": bar_ts})
                elif lo <= sell_trigger:
                    in_trade    = "SELL"
                    entry_price = sell_trigger
                    sl          = entry_price + 20
                    trades.append({"type": "SELL", "price": entry_price, "date": dt_s, "time_entry": bar_ts})

            elif in_trade == "BUY":
                profit = close - entry_price
                if profit >= 40:
                    steps  = int((profit - 40) / 10)
                    new_sl = entry_price + steps * 10
                    sl     = max(sl, new_sl)
                if lo <= sl:
                    pnl     = (sl - entry_price) * qty
                    capital += pnl
                    trades[-1].update({"exit": sl, "pnl": round(pnl, 2),
                                       "date_exit": dt_s, "time_exit": bar_ts, "exit_reason": "TRAIL_SL"})
                    in_trade = None
                    equity.append({"date": dt_s, "equity": round(capital, 2)})

            elif in_trade == "SELL":
                profit = entry_price - close
                if profit >= 40:
                    steps  = int((profit - 40) / 10)
                    new_sl = entry_price - steps * 10
                    sl     = min(sl, new_sl)
                if hi >= sl:
                    pnl     = (entry_price - sl) * qty
                    capital += pnl
                    trades[-1].update({"exit": sl, "pnl": round(pnl, 2),
                                       "date_exit": dt_s, "time_exit": bar_ts, "exit_reason": "TRAIL_SL"})
                    in_trade = None
                    equity.append({"date": dt_s, "equity": round(capital, 2)})

        # End of day: square off any open position at last close
        if in_trade and trades and "pnl" not in trades[-1]:
            last_close = float(grp["close"].iloc[-1])
            last_ts = int(pd.Timestamp(grp.iloc[-1][dt_col]).timestamp()) if dt_col in grp.columns else 0
            pnl = (last_close - entry_price) * qty if in_trade == "BUY" \
                  else (entry_price - last_close) * qty
            capital += pnl
            trades[-1].update({"exit": last_close, "pnl": round(pnl, 2),
                                "date_exit": str(day), "time_exit": last_ts, "exit_reason": "EOD"})
            equity.append({"date": str(day), "equity": round(capital, 2)})

    done = [t for t in trades if "pnl" in t]
    if not done:
        return {"error": "No completed trades — try a wider date range (at least 3 months of 15-min data)"}

    pnls    = [t["pnl"] for t in done]
    winners = [p for p in pnls if p > 0]
    losers  = [p for p in pnls if p <= 0]
    eq_vals = [e["equity"] for e in equity]
    peak = initial_capital
    max_dd = 0.0
    for eq in eq_vals:
        if eq > peak:
            peak = eq
        dd = (peak - eq) / peak * 100
        if dd > max_dd:
            max_dd = dd
    ps     = pd.Series(pnls)
    sharpe = float(ps.mean() / ps.std() * np.sqrt(252)) if ps.std() > 0 else 0.0

    return {
        "symbol": symbol,
        "strategy": "15-Min Opening Range Breakout",
        "start_date": start_date, "end_date": end_date,
        "initial_capital": initial_capital,
        "final_capital":   round(capital, 2),
        "total_pnl":       round(capital - initial_capital, 2),
        "total_trades":    len(done),
        "winning_trades":  len(winners),
        "losing_trades":   len(losers),
        "win_rate":        round(len(winners) / len(done) * 100, 1),
        "avg_win":         round(float(np.mean(winners)), 2) if winners else 0,
        "avg_loss":        round(float(np.mean(losers)),  2) if losers  else 0,
        "max_drawdown":    round(max_dd, 2),
        "sharpe_ratio":    round(sharpe, 2),
        "equity_curve":    equity,
        "trades":          done[:50],
        "candles":         _build_candles(df, symbol)[-3000:],
        "source":          df.attrs.get("source", "yfinance"),
    }

def run_backtest(symbol, strategy, start_date, end_date,
                 interval="1d", initial_capital=100000.0, qty=1) -> dict:
    if strategy == "orb_15min":
        return _run_orb(symbol, start_date, end_date, initial_capital, qty)

    yf_sym = get_yf_symbol(symbol)
    if interval in ("1m", "2m", "5m", "15m", "30m", "1h"):
        df = download_intraday_chunked(yf_sym, start_date, end_date, interval)
    elif interval == "1d":
        df = _fetch_daily(symbol, start_date, end_date)
    else:
        df = yf.download(yf_sym, start=start_date, end=end_date,
                         interval=interval, progress=False, auto_adjust=True)
    if df.empty or len(df) < 30:
        if interval in ("1m", "5m", "15m", "30m", "1h"):
            return {"error": (
                f"Insufficient intraday data for {symbol} ({interval}). "
                f"Yahoo Finance only provides ~60 days of intraday history. "
                f"Connect Angel One in Settings for deeper history (up to 200 days for 15m)."
            )}
        return {"error": f"Insufficient data for {symbol}"}

    df.columns = [c[0].lower() if isinstance(c, tuple) else c.lower() for c in df.columns]
    if "date" not in df.columns and df.index.name:
        df = df.reset_index()

    df = _compute_indicators_full(df)
    close = df["close"].squeeze()

    sig = pd.Series(0, index=df.index)

    if strategy == "rsi_oversold":
        sig[df["rsi"] < 30] = 1
        sig[df["rsi"] > 70] = -1

    elif strategy == "macd_crossover":
        cross = pd.Series(np.where(df["macd"] > df["macd_signal"], 1, -1), index=df.index)
        sig = cross.diff().apply(lambda x: 1 if x > 0 else (-1 if x < 0 else 0))

    elif strategy == "ema_crossover":
        cross = pd.Series(np.where(df["ema20"] > df["ema50"], 1, -1), index=df.index)
        sig = cross.diff().apply(lambda x: 1 if x > 0 else (-1 if x < 0 else 0))

    elif strategy == "bb_breakout":
        sig[close < df["bb_lower"]] = 1
        sig[close > df["bb_upper"]] = -1

    elif strategy == "vwap_crossover":
        cross = pd.Series(np.where(close > df["vwap"], 1, -1), index=df.index)
        sig = cross.diff().apply(lambda x: 1 if x > 0 else (-1 if x < 0 else 0))

    elif strategy == "ema_9_21":
        cross = pd.Series(np.where(df["ema9"] > df["ema21"], 1, -1), index=df.index)
        sig = cross.diff().apply(lambda x: 1 if x > 0 else (-1 if x < 0 else 0))

    elif strategy == "rsi_macd":
        sig[(df["rsi"] < 45) & (df["macd"] > df["macd_signal"])] = 1
        sig[(df["rsi"] > 55) & (df["macd"] < df["macd_signal"])] = -1

    elif strategy == "stochastic":
        buy  = (df["stoch_k"] > df["stoch_d"]) & \
               (df["stoch_k"].shift() <= df["stoch_d"].shift()) & (df["stoch_k"] < 80)
        sell = (df["stoch_k"] < df["stoch_d"]) & \
               (df["stoch_k"].shift() >= df["stoch_d"].shift()) & (df["stoch_k"] > 20)
        sig[buy]  = 1
        sig[sell] = -1

    elif strategy == "supertrend":
        cross = df["supertrend_dir"].diff()
        sig[cross > 0] = 1
        sig[cross < 0] = -1

    elif strategy == "adx_trend":
        strong = df["adx"] > 25
        buy_cond  = strong & (df["plus_di"]  > df["minus_di"]) & (df["ema20"] > df["ema50"])
        sell_cond = strong & (df["minus_di"] > df["plus_di"])  & (df["ema20"] < df["ema50"])
        sig[buy_cond]  = 1
        sig[sell_cond] = -1

    return _simulate(df, sig, STRATEGIES.get(strategy, strategy),
                     symbol, start_date, end_date, initial_capital, qty)


# ─── Custom AI strategy runner ───────────────────────────────────────────────

def run_custom_backtest(symbol, description, start_date, end_date,
                        interval="1d", initial_capital=100000.0, qty=1) -> dict:
    try:
        ai = _groq_parse_strategy(description)
    except ValueError as e:
        return {"error": str(e)}
    except Exception as e:
        logger.warning("Groq parse failed: %s", e)
        return {"error": "AI could not parse your strategy. Please describe it using indicator names (RSI, EMA, MACD, VWAP, etc.)"}

    buy_conds  = ai.get("buy_conditions",  [])
    sell_conds = ai.get("sell_conditions", [])
    buy_logic  = ai.get("buy_logic",  "AND")
    sell_logic = ai.get("sell_logic", "OR")

    if not buy_conds or not sell_conds:
        return {"error": "AI could not extract buy/sell conditions. Please be more specific."}

    yf_sym = get_yf_symbol(symbol)
    if interval in ("1m", "2m", "5m", "15m", "30m", "1h"):
        df = download_intraday_chunked(yf_sym, start_date, end_date, interval)
    elif interval == "1d":
        df = _fetch_daily(symbol, start_date, end_date)
    else:
        df = yf.download(yf_sym, start=start_date, end=end_date,
                         interval=interval, progress=False, auto_adjust=True)
    if df.empty or len(df) < 30:
        if interval in ("1m", "5m", "15m", "30m", "1h"):
            return {"error": (
                f"Insufficient intraday data for {symbol} ({interval}). "
                f"Yahoo Finance only provides ~60 days of intraday history. "
                f"Connect Angel One in Settings for deeper history (up to 200 days for 15m)."
            )}
        return {"error": f"Insufficient data for {symbol}"}

    df.columns = [c[0].lower() if isinstance(c, tuple) else c.lower() for c in df.columns]
    df = df.reset_index()
    df = _compute_indicators_full(df)
    df = df.fillna(0)

    sig = pd.Series(0, index=df.index)
    for idx in range(len(df)):
        row = df.iloc[idx].to_dict()
        if _eval_conditions(row, buy_conds,  buy_logic):
            sig.iloc[idx] = 1
        elif _eval_conditions(row, sell_conds, sell_logic):
            sig.iloc[idx] = -1

    result = _simulate(df, sig,
                       ai.get("strategy_name", "Custom AI Strategy"),
                       symbol, start_date, end_date, initial_capital, qty)

    result["ai_interpretation"] = {
        "strategy_name": ai.get("strategy_name", "Custom AI Strategy"),
        "explanation":   ai.get("explanation",   ""),
        "buy_conditions":  buy_conds,
        "sell_conditions": sell_conds,
    }
    return result
