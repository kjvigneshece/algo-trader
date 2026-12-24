import json
import logging
import os
import re
import time
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

_CACHE: dict = {}
_CACHE_TTL = 300
_blocked_until = 0.0

SYSTEM_PROMPT = """You are an expert Indian options trader specialising in NSE/BSE markets.
You receive multi-timeframe OHLCV data, all detected chart patterns, and technical indicators.
Your job is to identify every visible pattern, combine them with the higher-timeframe trend,
and suggest a high-probability CE or PE paper trade with clear reasoning.
Always respond in valid JSON — no other text."""

MODE_INSTRUCTIONS = {
    'standard': (
        "Identify the best CE or PE trade based on the full technical picture."
        "\nIn 'insights' give one sentence summarising the overall market bias."
    ),
    'edge': (
        "Act as a Trading Edge Finder. Identify market inefficiencies in this symbol based on "
        "price behaviour, volatility and liquidity. Find asymmetric risk/reward opportunities. "
        "In 'insights' (2-3 sentences) explain the specific edge this setup provides and why it is asymmetric."
    ),
    'regime': (
        "Act as a Market Regime Specialist. Classify the current market condition as: "
        "TRENDING (clear directional move), RANGING (sideways), HIGH_VOLATILITY or LOW_VOLATILITY. "
        "Explain how the chosen strategy performs in this regime. "
        "In 'insights' name the regime and explain how to adapt the trade for it."
    ),
    'session': (
        "Act as a Trading Session Analyst for NSE. Sessions: Pre-open 9:00-9:15, "
        "Morning 9:15-11:30 (high liquidity, breakouts), Afternoon 11:30-1:30 (ranging), "
        "Closing 1:30-3:30 (institutional activity). "
        "In 'insights' identify which session pattern is active, the liquidity profile, "
        "and optimal timing for entry based on this symbol's session behaviour."
    ),
    'failed': (
        "Act as a Failed Setup Investigator. Examine why this setup could fail. "
        "Identify common traps: false breakouts, liquidity sweeps, divergence traps, news risk. "
        "In 'insights' (2-3 sentences) describe the top failure scenario and the filter to avoid it."
    ),
    'entry': (
        "Act as an Entry Precision Researcher. Compare three entry methods for this setup: "
        "(1) Pullback entry — wait for retracement to EMA/support, "
        "(2) Breakout retest — enter after confirmed break and pullback to breakout level, "
        "(3) Confirmation entry — wait for next candle close to confirm direction. "
        "In 'insights' recommend the best method with the specific price trigger level."
    ),
    'correlation': (
        "Act as a Correlation Analyst for NSE. Analyse this symbol's relationship with NIFTY 50, "
        "its sector index, and global risk sentiment (DXY/US futures direction). "
        "In 'insights' explain whether the current move is in sync or diverging from NIFTY, "
        "what that implies for the trade, and whether the global cue supports or contradicts the setup."
    ),
}

PROMPT_TEMPLATE = """Analyse this Indian market data for an options trade:

Symbol: {symbol}
Current Price: {price}
Entry Interval: {interval}

{trend_section}

Technical Indicators ({interval}):
{indicators}

Detected Chart Patterns (ALL timeframes):
{patterns}

Last 10 candles — {interval} (open|high|low|close):
{candles}

Analysis Mode: {mode_instruction}

Respond ONLY with this JSON (all fields required):
{{
  "direction": "CE" or "PE",
  "entry": <number>,
  "target": <number>,
  "stop_loss": <number>,
  "confidence": <0-100>,
  "risk_reward": <number>,
  "trend": "BULLISH" or "BEARISH" or "NEUTRAL",
  "reasoning": "<3-4 sentences: detected patterns, higher-TF trend, why this direction, key risk>",
  "insights": "<mode-specific analysis in 2-3 sentences>",
  "key_levels": {{"support": <number>, "resistance": <number>}}
}}"""


def _parse_json_loose(raw):
    if not raw:
        return None
    raw = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.M).strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.S)
        if not m:
            return None
        try:
            return json.loads(m.group(0))
        except json.JSONDecodeError:
            return None


def _validate(r):
    try:
        if not isinstance(r, dict) or r.get("direction") not in ("CE", "PE"):
            return None
        for k in ("entry", "target", "stop_loss"):
            r[k] = float(r[k])
        e, t, s = r["entry"], r["target"], r["stop_loss"]
        if r["direction"] == "CE" and not (t > e > s):
            return None
        if r["direction"] == "PE" and not (t < e < s):
            return None
        r["confidence"] = max(0, min(100, int(float(r.get("confidence", 50)))))
        r["risk_reward"] = round(abs(t - e) / max(abs(s - e), 0.01), 2)
        trend = str(r.get("trend", "")).upper()
        if trend not in ("BULLISH", "BEARISH", "NEUTRAL"):
            trend = "BULLISH" if r["direction"] == "CE" else "BEARISH"
        r["trend"] = trend
        kl = r.get("key_levels") or {}
        r["key_levels"] = {"support": float(kl["support"]), "resistance": float(kl["resistance"])}
        r["reasoning"] = str(r.get("reasoning", ""))[:800]
        r["insights"]  = str(r.get("insights",  ""))[:600]
        return r
    except (KeyError, TypeError, ValueError):
        return None


def _cache_key(symbol, interval, candles, mode):
    last = candles[-1] if candles else {}
    ts = last.get("time") or last.get("timestamp") or last.get("datetime") or last.get("date")
    if ts is None:
        ts = int(time.time() // 120)
    return (symbol, interval, str(ts), mode)


def _build_trend_section(trend_context: Optional[dict]) -> str:
    if not trend_context:
        return ""
    tf  = trend_context["interval"].upper()
    rsi = trend_context.get("rsi")
    above_ema50 = trend_context.get("price_above_ema50")
    macd_cross  = trend_context.get("macd_crossover")
    macd_cross_ = trend_context.get("macd_crossunder")
    trend_dir   = "BULLISH" if above_ema50 else "BEARISH" if above_ema50 is False else "UNKNOWN"
    macd_str    = "bullish crossover" if macd_cross else ("bearish crossunder" if macd_cross_ else "no recent cross")
    return (
        f"Higher-Timeframe Trend ({tf}):\n"
        f"- Overall bias: {trend_dir}\n"
        f"- RSI ({tf}): {rsi if rsi is not None else 'N/A'}\n"
        f"- Price above EMA50 ({tf}): {above_ema50}\n"
        f"- MACD ({tf}): {macd_str}\n"
    )


def analyze_with_groq(
    symbol, current_price, interval, indicators, patterns, candles,
    trend_context: Optional[dict] = None,
    mode: str = "standard",
) -> dict:
    global _blocked_until

    if not settings.groq_api_key:
        return _rule_based(symbol, current_price, indicators, patterns, trend_context)

    key = _cache_key(symbol, interval, candles, mode)
    hit = _CACHE.get(key)
    if hit and time.time() - hit[0] < _CACHE_TTL:
        return hit[1]

    if time.time() < _blocked_until:
        return _rule_based(symbol, current_price, indicators, patterns, trend_context)

    try:
        from groq import Groq
        client = Groq(api_key=settings.groq_api_key)

        ind_str = "\n".join(
            f"- {k}: {v}" for k, v in indicators.items()
            if not isinstance(v, list) and v is not None
        )
        pat_str = (
            "\n".join(f"- {p['name']} ({p['type']}): {p['description']}" for p in patterns)
            or "None detected"
        )
        c_str = "\n".join(
            f"{c['open']}|{c['high']}|{c['low']}|{c['close']}" for c in candles[-10:]
        )
        trend_section    = _build_trend_section(trend_context)
        mode_instruction = MODE_INSTRUCTIONS.get(mode, MODE_INSTRUCTIONS["standard"])

        prompt = PROMPT_TEMPLATE.format(
            symbol=symbol, price=current_price, interval=interval,
            trend_section=trend_section,
            indicators=ind_str, patterns=pat_str, candles=c_str,
            mode_instruction=mode_instruction,
        )

        resp = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user",   "content": prompt},
            ],
            temperature=0.15,
            max_tokens=1200,
            response_format={"type": "json_object"},
        )
        choice = resp.choices[0]
        raw    = choice.message.content
        parsed = _parse_json_loose(raw)
        result = _validate(parsed)

        if result is None:
            logger.warning("Groq output unusable (finish_reason=%s): %r",
                           choice.finish_reason, (raw or "")[:500])
            _blocked_until = time.time() + 30
            return _rule_based(symbol, current_price, indicators, patterns, trend_context)

        result["source"] = "groq"
        _CACHE.clear()
        _CACHE[key] = (time.time(), result)
        return result

    except Exception as e:
        status = getattr(e, "status_code", None)
        logger.warning("Groq failed: %s", e)
        _blocked_until = time.time() + (60 if status == 429 else 30)
        return _rule_based(symbol, current_price, indicators, patterns, trend_context)


def _rule_based(
    symbol, price, indicators, patterns,
    trend_context: Optional[dict] = None,
) -> dict:
    bull, bear = 0, 0

    if indicators.get("rsi"):
        if indicators["rsi"] < 40:   bull += 2
        elif indicators["rsi"] > 60: bear += 2
    if indicators.get("macd_crossover"):  bull += 3
    if indicators.get("macd_crossunder"): bear += 3
    if indicators.get("price_above_ema20"): bull += 1
    else:                                   bear += 1
    if indicators.get("price_above_ema50"): bull += 1
    else:                                   bear += 1

    if trend_context:
        above = trend_context.get("price_above_ema50")
        if above is True:   bull += 3
        elif above is False: bear += 3
        tc_rsi = trend_context.get("rsi") or 50
        if tc_rsi < 40:   bull += 1
        elif tc_rsi > 60: bear += 1
        if trend_context.get("macd_crossover"):  bull += 2
        if trend_context.get("macd_crossunder"): bear += 2

    for p in patterns:
        if p["type"] == "bullish": bull += 2
        elif p["type"] == "bearish": bear += 2

    total = bull + bear or 1

    raw_atr = indicators.get("atr") or 0
    atr = max(raw_atr, price * 0.005)

    tf_note = f" ({trend_context['interval'].upper()} trend aligned)" if trend_context else ""
    pat_note = (", ".join(p["name"] for p in patterns[:3]) + " detected.") if patterns else "No strong patterns."

    if bull >= bear:
        entry, tgt, sl = price, round(price + 2 * atr, 1), round(price - atr, 1)
        conf = int(min(75, 40 + (bull / total) * 50))
        return {
            "direction": "CE", "entry": entry, "target": tgt, "stop_loss": sl,
            "confidence": conf,
            "risk_reward": round(abs(tgt - entry) / max(abs(sl - entry), 0.01), 2),
            "trend": "BULLISH",
            "reasoning": (
                f"{pat_note} Bullish bias{tf_note}. "
                f"RSI={indicators.get('rsi', 'N/A')}, bull score {bull} vs bear {bear}. "
                f"Entry near current price; target 2×ATR above, SL 1×ATR below."
            ),
            "insights": "Rule-based fallback: Groq AI unavailable. Signals favour bullish bias.",
            "key_levels": {
                "support":    round(price - 1.5 * atr, 1),
                "resistance": round(price + 1.5 * atr, 1),
            },
            "source": "rule_based",
        }
    else:
        entry, tgt, sl = price, round(price - 2 * atr, 1), round(price + atr, 1)
        conf = int(min(75, 40 + (bear / total) * 50))
        return {
            "direction": "PE", "entry": entry, "target": tgt, "stop_loss": sl,
            "confidence": conf,
            "risk_reward": round(abs(tgt - entry) / max(abs(sl - entry), 0.01), 2),
            "trend": "BEARISH",
            "reasoning": (
                f"{pat_note} Bearish bias{tf_note}. "
                f"RSI={indicators.get('rsi', 'N/A')}, bear score {bear} vs bull {bull}. "
                f"Entry near current price; target 2×ATR below, SL 1×ATR above."
            ),
            "insights": "Rule-based fallback: Groq AI unavailable. Signals favour bearish bias.",
            "key_levels": {
                "support":    round(price - 1.5 * atr, 1),
                "resistance": round(price + 1.5 * atr, 1),
            },
            "source": "rule_based",
        }
