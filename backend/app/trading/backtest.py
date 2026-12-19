import pandas as pd
import numpy as np
import yfinance as yf
from app.broker.data_feed import get_yf_symbol

STRATEGIES = {
    "rsi_oversold": "RSI Oversold/Overbought",
    "macd_crossover": "MACD Crossover",
    "ema_crossover": "EMA 20/50 Crossover",
    "bb_breakout": "Bollinger Band Breakout",
}


def run_backtest(symbol, strategy, start_date, end_date, interval="1d", initial_capital=100000.0, qty=1) -> dict:
    yf_sym = get_yf_symbol(symbol)
    df = yf.download(yf_sym, start=start_date, end=end_date, interval=interval, progress=False, auto_adjust=True)
    if df.empty or len(df) < 30:
        return {"error": f"Insufficient data for {symbol}"}

    df.columns = [c[0].lower() if isinstance(c, tuple) else c.lower() for c in df.columns]
    df = df.reset_index()

    close = df["close"].squeeze()

    delta = close.diff()
    gain = delta.where(delta > 0, 0).rolling(14).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(14).mean()
    rsi = 100 - (100 / (1 + gain / loss.replace(0, np.nan)))
    ema12 = close.ewm(span=12).mean()
    ema26 = close.ewm(span=26).mean()
    macd = ema12 - ema26
    macd_sig = macd.ewm(span=9).mean()
    ema20 = close.ewm(span=20).mean()
    ema50 = close.ewm(span=50).mean()
    sma20 = close.rolling(20).mean()
    std20 = close.rolling(20).std()
    bb_upper = sma20 + 2*std20
    bb_lower = sma20 - 2*std20

    sig = pd.Series(0, index=df.index)
    if strategy == "rsi_oversold":
        sig[rsi < 30] = 1
        sig[rsi > 70] = -1
    elif strategy == "macd_crossover":
        cross = pd.Series(np.where(macd > macd_sig, 1, -1), index=df.index)
        sig = cross.diff().apply(lambda x: 1 if x > 0 else (-1 if x < 0 else 0))
    elif strategy == "ema_crossover":
        cross = pd.Series(np.where(ema20 > ema50, 1, -1), index=df.index)
        sig = cross.diff().apply(lambda x: 1 if x > 0 else (-1 if x < 0 else 0))
    elif strategy == "bb_breakout":
        sig[close > bb_upper] = -1
        sig[close < bb_lower] = 1

    trades = []
    pos, ep, capital = 0, 0.0, initial_capital
    equity = [{"date": str(df.iloc[0].get("date", df.index[0])), "equity": initial_capital}]

    for idx in range(len(df)):
        s = sig.iloc[idx]
        cp = float(close.iloc[idx])
        dt = str(df.iloc[idx].get("date", df.index[idx]) if "date" in df.columns else df.index[idx])
        if s == 1 and pos == 0:
            pos, ep = qty, cp
            trades.append({"type":"BUY","price":cp,"date":dt})
        elif s == -1 and pos > 0:
            pnl = (cp-ep)*pos
            capital += pnl
            trades[-1].update({"exit":cp,"pnl":round(pnl,2),"date_exit":dt})
            pos = 0
            equity.append({"date":dt,"equity":round(capital,2)})
        elif s == -1 and pos == 0:
            pos, ep = -qty, cp
            trades.append({"type":"SELL","price":cp,"date":dt})
        elif s == 1 and pos < 0:
            pnl = (ep-cp)*abs(pos)
            capital += pnl
            trades[-1].update({"exit":cp,"pnl":round(pnl,2),"date_exit":dt})
            pos = 0
            equity.append({"date":dt,"equity":round(capital,2)})

    done = [t for t in trades if "pnl" in t]
    if not done:
        return {"error": "No completed trades"}
    pnls = [t["pnl"] for t in done]
    winners = [p for p in pnls if p > 0]
    losers = [p for p in pnls if p <= 0]
    eq_vals = [e["equity"] for e in equity]
    peak, max_dd = initial_capital, 0.0
    for eq in eq_vals:
        if eq > peak: peak = eq
        dd = (peak-eq)/peak*100
        if dd > max_dd: max_dd = dd
    ps = pd.Series(pnls)
    sharpe = float(ps.mean()/ps.std()*np.sqrt(252)) if ps.std() > 0 else 0.0
    return {
        "symbol":symbol,"strategy":STRATEGIES.get(strategy,strategy),
        "start_date":start_date,"end_date":end_date,"initial_capital":initial_capital,
        "final_capital":round(capital,2),"total_pnl":round(capital-initial_capital,2),
        "total_trades":len(done),"winning_trades":len(winners),"losing_trades":len(losers),
        "win_rate":round(len(winners)/len(done)*100,1),"avg_win":round(np.mean(winners),2) if winners else 0,
        "avg_loss":round(np.mean(losers),2) if losers else 0,"max_drawdown":round(max_dd,2),
        "sharpe_ratio":round(sharpe,2),"equity_curve":equity,"trades":done[:50],
    }
