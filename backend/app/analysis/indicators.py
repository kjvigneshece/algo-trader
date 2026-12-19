import pandas as pd
import numpy as np
from typing import List


def compute_indicators(candles: List[dict]) -> dict:
    if len(candles) < 30:
        return {}
    df = pd.DataFrame(candles)
    for col in ["open", "high", "low", "close", "volume"]:
        df[col] = df[col].astype(float)

    delta = df["close"].diff()
    gain = delta.where(delta > 0, 0).rolling(14).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(14).mean()
    df["rsi"] = 100 - (100 / (1 + gain / loss.replace(0, np.nan)))

    ema12 = df["close"].ewm(span=12).mean()
    ema26 = df["close"].ewm(span=26).mean()
    df["macd"] = ema12 - ema26
    df["macd_signal"] = df["macd"].ewm(span=9).mean()
    df["macd_hist"] = df["macd"] - df["macd_signal"]

    sma20 = df["close"].rolling(20).mean()
    std20 = df["close"].rolling(20).std()
    df["bb_upper"] = sma20 + 2 * std20
    df["bb_mid"] = sma20
    df["bb_lower"] = sma20 - 2 * std20

    df["ema20"] = df["close"].ewm(span=20).mean()
    df["ema50"] = df["close"].ewm(span=50).mean()
    df["ema200"] = df["close"].ewm(span=200).mean()

    hl = df["high"] - df["low"]
    hc = (df["high"] - df["close"].shift()).abs()
    lc = (df["low"] - df["close"].shift()).abs()
    df["atr"] = pd.concat([hl, hc, lc], axis=1).max(axis=1).rolling(14).mean()

    typical = (df["high"] + df["low"] + df["close"]) / 3
    df["vwap"] = (typical * df["volume"]).cumsum() / df["volume"].cumsum()

    last = df.iloc[-1]
    prev = df.iloc[-2]

    def s(v):
        return round(float(v), 2) if v == v else None

    return {
        "rsi": s(last["rsi"]),
        "macd": s(last["macd"]),
        "macd_signal": s(last["macd_signal"]),
        "macd_hist": s(last["macd_hist"]),
        "bb_upper": s(last["bb_upper"]),
        "bb_mid": s(last["bb_mid"]),
        "bb_lower": s(last["bb_lower"]),
        "ema20": s(last["ema20"]),
        "ema50": s(last["ema50"]),
        "ema200": s(last["ema200"]),
        "atr": s(last["atr"]),
        "vwap": s(last["vwap"]),
        "macd_crossover": bool(last["macd"] > last["macd_signal"] and prev["macd"] <= prev["macd_signal"]),
        "macd_crossunder": bool(last["macd"] < last["macd_signal"] and prev["macd"] >= prev["macd_signal"]),
        "rsi_overbought": bool(last["rsi"] > 70) if last["rsi"] == last["rsi"] else False,
        "rsi_oversold": bool(last["rsi"] < 30) if last["rsi"] == last["rsi"] else False,
        "price_above_ema20": bool(last["close"] > last["ema20"]),
        "price_above_ema50": bool(last["close"] > last["ema50"]),
        "bb_series": df[["time","bb_upper","bb_mid","bb_lower"]].dropna().tail(100).to_dict("records"),
        "ema20_series": df[["time","ema20"]].dropna().tail(100).to_dict("records"),
        "ema50_series": df[["time","ema50"]].dropna().tail(100).to_dict("records"),
        "vwap_series": df[["time","vwap"]].dropna().tail(100).to_dict("records"),
    }
