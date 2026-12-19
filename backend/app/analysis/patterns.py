import pandas as pd
import numpy as np
from typing import List


def detect_patterns(candles: List[dict]) -> List[dict]:
    if len(candles) < 5:
        return []
    df = pd.DataFrame(candles)
    for col in ["open","high","low","close"]:
        df[col] = df[col].astype(float)
    patterns = []
    n = len(df)
    i = n - 1
    c, p = df.iloc[i], df.iloc[i-1]
    p2 = df.iloc[i-2] if i >= 2 else None

    body_c = abs(c["close"] - c["open"])
    body_p = abs(p["close"] - p["open"])
    rng_c = c["high"] - c["low"]
    lower = min(c["open"], c["close"]) - c["low"]
    upper = c["high"] - max(c["open"], c["close"])

    if rng_c > 0 and body_c / rng_c < 0.1:
        patterns.append({"name":"Doji","type":"neutral","description":"Market indecision — potential turning point"})
    if body_c > 0 and lower >= 2*body_c and upper < body_c and p["close"] < p["open"]:
        patterns.append({"name":"Hammer","type":"bullish","description":"Bullish reversal — buyers absorbed selling pressure"})
    if body_c > 0 and upper >= 2*body_c and lower < body_c and p["close"] > p["open"]:
        patterns.append({"name":"Shooting Star","type":"bearish","description":"Bearish reversal — sellers overwhelmed buyers"})
    if (p["close"] < p["open"] and c["close"] > c["open"] and
            c["open"] < p["close"] and c["close"] > p["open"] and body_c > body_p):
        patterns.append({"name":"Bullish Engulfing","type":"bullish","description":"Strong bullish reversal signal"})
    if (p["close"] > p["open"] and c["close"] < c["open"] and
            c["open"] > p["close"] and c["close"] < p["open"] and body_c > body_p):
        patterns.append({"name":"Bearish Engulfing","type":"bearish","description":"Strong bearish reversal signal"})
    if p2 is not None:
        star_body = abs(p["close"] - p["open"])
        star_range = p["high"] - p["low"] + 0.001
        if (p2["close"] < p2["open"] and star_body/star_range < 0.3 and c["close"] > c["open"] and
                c["close"] > (p2["open"]+p2["close"])/2):
            patterns.append({"name":"Morning Star","type":"bullish","description":"3-candle bullish reversal"})
        if (p2["close"] > p2["open"] and star_body/star_range < 0.3 and c["close"] < c["open"] and
                c["close"] < (p2["open"]+p2["close"])/2):
            patterns.append({"name":"Evening Star","type":"bearish","description":"3-candle bearish reversal"})

    if n >= 20:
        w = min(30, n)
        highs = df["high"].values[-w:]
        lows = df["low"].values[-w:]
        mx = int(np.argmax(highs))
        if 5 < mx < w-5:
            lp = highs[:mx].max(); rp = highs[mx+1:].max()
            if abs(lp-rp)/max(lp,0.001) < 0.015:
                patterns.append({"name":"Double Top","type":"bearish","description":"Resistance tested twice — bearish reversal"})
        mn = int(np.argmin(lows))
        if 5 < mn < w-5:
            lt = lows[:mn].min(); rt = lows[mn+1:].min()
            if abs(lt-rt)/max(lt,0.001) < 0.015:
                patterns.append({"name":"Double Bottom","type":"bullish","description":"Support tested twice — bullish reversal"})
        r20 = df.tail(20)
        if r20["high"].std()/r20["high"].mean() < 0.005 and np.polyfit(range(20),r20["low"].values,1)[0] > 0:
            patterns.append({"name":"Ascending Triangle","type":"bullish","description":"Bullish breakout setup"})
        if r20["low"].std()/r20["low"].mean() < 0.005 and np.polyfit(range(20),r20["high"].values,1)[0] < 0:
            patterns.append({"name":"Descending Triangle","type":"bearish","description":"Bearish breakdown setup"})
    return patterns
