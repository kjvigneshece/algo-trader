import pandas as pd
import numpy as np
from typing import List


def detect_patterns(candles: List[dict], drop_forming: bool = True) -> List[dict]:
    """
    Detect candlestick and chart patterns on the latest CLOSED candle.

    drop_forming=True  -> last candle in `candles` is still forming, so ignore it.
    drop_forming=False -> all candles passed in are already closed.
    """
    if len(candles) < 6:
        return []

    df = pd.DataFrame(candles)
    for col in ["open", "high", "low", "close"]:
        df[col] = df[col].astype(float)

    # CHANGE 1: never act on a candle that is still forming
    if drop_forming:
        df = df.iloc[:-1].reset_index(drop=True)

    n = len(df)
    if n < 5:
        return []

    # CHANGE 2: volatility yardstick (ATR-like) used for every tolerance
    atr = (df["high"] - df["low"]).tail(14).mean()
    if not atr > 0:
        return []

    i = n - 1
    c, p = df.iloc[i], df.iloc[i - 1]
    p2 = df.iloc[i - 2] if i >= 2 else None

    # CHANGE 3: trend context (price before the signal candle vs its 10-candle mean)
    closes = df["close"].values
    sma10 = closes[max(0, i - 10):i].mean()
    downtrend = p["close"] < sma10
    uptrend = p["close"] > sma10

    body_c = abs(c["close"] - c["open"])
    body_p = abs(p["close"] - p["open"])
    rng_c = c["high"] - c["low"]
    lower = min(c["open"], c["close"]) - c["low"]
    upper = c["high"] - max(c["open"], c["close"])

    patterns = []

    # ---------- Candlestick patterns ----------
    # Doji: tiny body AND a candle big enough to matter (ignore dead-flat candles)
    if rng_c >= 0.3 * atr and body_c / rng_c < 0.1:
        patterns.append({"name": "Doji", "type": "neutral",
                         "description": "Market indecision — potential turning point"})

    if body_c > 0 and lower >= 2 * body_c and upper < body_c and downtrend and rng_c >= 0.5 * atr:
        patterns.append({"name": "Hammer", "type": "bullish",
                         "description": "Bullish reversal — buyers absorbed selling pressure"})

    if body_c > 0 and upper >= 2 * body_c and lower < body_c and uptrend and rng_c >= 0.5 * atr:
        patterns.append({"name": "Shooting Star", "type": "bearish",
                         "description": "Bearish reversal — sellers overwhelmed buyers"})

    if (downtrend and p["close"] < p["open"] and c["close"] > c["open"] and
            c["open"] <= p["close"] and c["close"] >= p["open"] and body_c > body_p):
        patterns.append({"name": "Bullish Engulfing", "type": "bullish",
                         "description": "Strong bullish reversal signal"})

    if (uptrend and p["close"] > p["open"] and c["close"] < c["open"] and
            c["open"] >= p["close"] and c["close"] <= p["open"] and body_c > body_p):
        patterns.append({"name": "Bearish Engulfing", "type": "bearish",
                         "description": "Strong bearish reversal signal"})

    if p2 is not None:
        first_body = abs(p2["close"] - p2["open"])
        star_body = abs(p["close"] - p["open"])
        star_range = (p["high"] - p["low"]) or 1e-9
        first_is_big = first_body >= 0.6 * atr  # CHANGE 4: first candle must be a real move
        small_star = star_body / star_range < 0.3

        if (first_is_big and p2["close"] < p2["open"] and small_star and
                c["close"] > c["open"] and c["close"] > (p2["open"] + p2["close"]) / 2):
            patterns.append({"name": "Morning Star", "type": "bullish",
                             "description": "3-candle bullish reversal"})
        if (first_is_big and p2["close"] > p2["open"] and small_star and
                c["close"] < c["open"] and c["close"] < (p2["open"] + p2["close"]) / 2):
            patterns.append({"name": "Evening Star", "type": "bearish",
                             "description": "3-candle bearish reversal"})

    # ---------- Chart patterns (need history) ----------
    if n >= 20:
        w = min(30, n)
        highs = df["high"].values[-w:]
        lows = df["low"].values[-w:]
        last_close = c["close"]
        tol = 0.3 * atr          # CHANGE 5: peaks/troughs "equal" if within 0.3 ATR
        min_depth = 2.0 * atr    # pullback between the two peaks must be meaningful
        gap = 3                  # ignore candles right next to the main peak

        # Double Top
        mx = int(np.argmax(highs))
        mask = np.ones(w, dtype=bool)
        mask[max(0, mx - gap):mx + gap + 1] = False
        if mask.any():
            other = int(np.argmax(np.where(mask, highs, -np.inf)))
            a, b = sorted((mx, other))
            if (b - a) >= 8 and abs(highs[mx] - highs[other]) < tol:
                trough = lows[a:b + 1].min()
                peak = min(highs[mx], highs[other])
                # real pullback between peaks, and price has rolled over since
                if peak - trough >= min_depth and last_close < peak - 0.5 * atr:
                    patterns.append({"name": "Double Top", "type": "bearish",
                                     "description": "Resistance tested twice — bearish reversal"})

        # Double Bottom
        mn = int(np.argmin(lows))
        mask = np.ones(w, dtype=bool)
        mask[max(0, mn - gap):mn + gap + 1] = False
        if mask.any():
            other = int(np.argmin(np.where(mask, lows, np.inf)))
            a, b = sorted((mn, other))
            if (b - a) >= 8 and abs(lows[mn] - lows[other]) < tol:
                peak_between = highs[a:b + 1].max()
                bottom = max(lows[mn], lows[other])
                if peak_between - bottom >= min_depth and last_close > bottom + 0.5 * atr:
                    patterns.append({"name": "Double Bottom", "type": "bullish",
                                     "description": "Support tested twice — bullish reversal"})

        # Triangles: flat side vs sloping side, measured in ATR units over 20 candles
        r20 = df.tail(20)
        x = np.arange(20)
        hi_slope = np.polyfit(x, r20["high"].values, 1)[0] * 20   # total drift over window
        lo_slope = np.polyfit(x, r20["low"].values, 1)[0] * 20

        if abs(hi_slope) < 0.5 * atr and r20["high"].std() < 0.5 * atr and lo_slope > 1.0 * atr:
            patterns.append({"name": "Ascending Triangle", "type": "bullish",
                             "description": "Bullish breakout setup"})
        if abs(lo_slope) < 0.5 * atr and r20["low"].std() < 0.5 * atr and hi_slope < -1.0 * atr:
            patterns.append({"name": "Descending Triangle", "type": "bearish",
                             "description": "Bearish breakdown setup"})

    return patterns
