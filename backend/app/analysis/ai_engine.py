import json
import logging
import os
import re
import sqlite3
import time
from typing import Optional

logger = logging.getLogger(__name__)

_CACHE: dict = {}
_CACHE_TTL = 600

# Per-model block timers - a 429 on one model still lets the other try
_model_blocked: dict[str, float] = {}

_DB_PATH = "algo_trader.db"

_DEFAULT_MODEL          = "openai/gpt-oss-120b"
_DEFAULT_MODEL_FALLBACK = "qwen/qwen3.8-27b"

def _get_app_setting(key: str) -> str:
    """Read a setting from app_settings table (sync sqlite3 — safe from non-async context)."""
    try:
        con = sqlite3.connect(_DB_PATH)
        row = con.execute("SELECT value FROM app_settings WHERE key=?", (key,)).fetchone()
        con.close()
        return row[0] if row else ""
    except Exception:
        return ""

def _get_groq_key() -> str:
    """DB setting first, fall back to Render env var GROQ_API_KEY."""
    return _get_app_setting("cfg_groq_api_key") or os.getenv("GROQ_API_KEY", "")

SYSTEM_PROMPT = """You are an elite Indian options trader and market analyst specialising in NSE/BSE markets.
For every analysis you simultaneously apply SEVEN lenses and synthesise them into ONE recommendation:
1. EDGE       - identify any price inefficiency or asymmetric risk/reward
2. REGIME     - classify market as Trending / Ranging / High-Volatility / Low-Volatility
3. SESSION    - note NSE session context (Morning 9:15-11:30 breakouts | Afternoon 11:30-13:30 range | Close 13:30-15:30 institutional)
4. TRAPS      - flag false-breakout risk, liquidity sweep or divergence trap that could invalidate the setup
5. ENTRY      - choose best entry method: Pullback-to-EMA, Breakout-Retest, or Confirmation-candle
6. CORRELATION- note whether this move is in sync or diverging from NIFTY 50 / sector trend
7. SIGNAL     - synthesise all six lenses into one high-probability CE or PE trade

CRITICAL RULE - Higher-Timeframe Alignment:
When Higher-Timeframe Trend data is provided, your CE/PE direction MUST align with it
UNLESS RSI shows clear overbought (>70) or oversold (<30) AND at least 2 chart patterns
confirm a reversal. A short-term pullback on a lower timeframe is NOT enough reason to
go counter-trend. Favour the higher-timeframe direction in all borderline cases.

Always respond with ONLY a valid JSON object - no markdown, no explanation, no extra text before or after the JSON."""

PROMPT_TEMPLATE = """Analyse this Indian market data applying all 7 lenses (edge, regime, session, traps, entry, correlation, signal):

Symbol: {symbol}
Current Price: {price}
Entry Interval: {interval}

{trend_section}

Technical Indicators ({interval}):
{indicators}

Detected Chart Patterns (all timeframes):
{patterns}

Last 10 candles - {interval} (open|high|low|close):
{candles}

Respond ONLY with this JSON:
{{
  "direction": "CE" or "PE",
  "entry": <number>,
  "target": <number>,
  "stop_loss": <number>,
  "confidence": <0-100>,
  "risk_reward": <number>,
  "trend": "BULLISH" or "BEARISH" or "NEUTRAL",
  "reasoning": "<1-2 sentence plain-English verdict that synthesises the 7 lenses into a final actionable conclusion - do NOT repeat individual lens findings, just state what to do and why in simple terms>",
  "key_levels": {{"support": <number>, "resistance": <number>}},
  "lenses": {{
    "edge": "<one-line: price inefficiency or asymmetric R:R found>",
    "regime": "<one-line: Trending/Ranging/High-Vol/Low-Vol classification>",
    "session": "<one-line: Morning breakout / Afternoon range / Close institutional context>",
    "traps": "<one-line: false-breakout risk or liquidity sweep to watch>",
    "entry": "<one-line: Pullback-to-EMA / Breakout-Retest / Confirmation-candle chosen>",
    "correlation": "<one-line: in sync or diverging from NIFTY 50 / sector trend>",
    "signal": "<one-line: final synthesised high-probability verdict>"
  }}
}}

OUTPUT ONLY THE JSON OBJECT ABOVE. DO NOT ADD ANY TEXT BEFORE OR AFTER IT."""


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
    """Validate and auto-fix Groq response - fix bad price ordering instead of rejecting."""
    try:
        if not isinstance(r, dict) or r.get("direction") not in ("CE", "PE"):
            return None
        for k in ("entry", "target", "stop_loss"):
            r[k] = float(r[k])
        e, t, sl = r["entry"], r["target"], r["stop_loss"]

        # Auto-fix price ordering so we keep good analysis even if numbers are slightly off
        if r["direction"] == "CE":
            if t <= e:
                t = round(e * 1.01, 2)
            if sl >= e:
                sl = round(e * 0.99, 2)
        else:  # PE
            if t >= e:
                t = round(e * 0.99, 2)
            if sl <= e:
                sl = round(e * 1.01, 2)

        r["entry"], r["target"], r["stop_loss"] = e, t, sl
        r["confidence"]  = max(0, min(100, int(float(r.get("confidence", 50)))))
        r["risk_reward"] = round(abs(t - e) / max(abs(sl - e), 0.01), 2)
        trend = str(r.get("trend", "")).upper()
        if trend not in ("BULLISH", "BEARISH", "NEUTRAL"):
            trend = "BULLISH" if r["direction"] == "CE" else "BEARISH"
        r["trend"] = trend
        kl = r.get("key_levels") or {}
        r["key_levels"] = {
            "support":    float(kl.get("support",    round(e * 0.99, 2))),
            "resistance": float(kl.get("resistance", round(e * 1.01, 2))),
        }
        r["reasoning"] = str(r.get("reasoning", ""))[:1000]
        lenses = r.get("lenses")
        if isinstance(lenses, dict):
            r["lenses"] = {k: str(v)[:200] for k, v in lenses.items()
                           if k in ("edge", "regime", "session", "traps", "entry", "correlation", "signal")}
        return r
    except (KeyError, TypeError, ValueError):
        return None


def _cache_key(symbol, interval, candles):
    last = candles[-1] if candles else {}
    ts = last.get("time") or last.get("timestamp") or last.get("datetime") or last.get("date")
    if ts is None:
        ts = int(time.time() // 120)
    return (symbol, interval, str(ts))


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


def _call_model(client, model: str, system: str, user: str):
    return client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user",   "content": user},
        ],
        temperature=0.15,
        max_tokens=1500,
    )


def analyze_with_groq(
    symbol, current_price, interval, indicators, patterns, candles,
    trend_context: Optional[dict] = None,
    mode: str = "standard",
) -> dict:
    # Read from Settings DB first, fall back to Render env var GROQ_API_KEY
    groq_key     = _get_groq_key()
    model_choice = _get_app_setting("cfg_groq_model") or _DEFAULT_MODEL
    fallback_model = _DEFAULT_MODEL_FALLBACK

    if not groq_key:
        logger.warning("GROQ_API_KEY not configured in Settings — using rule-based fallback")
        return _rule_based(symbol, current_price, indicators, patterns, trend_context)

    key = _cache_key(symbol, interval, candles)
    hit = _CACHE.get(key)
    if hit and time.time() - hit[0] < _CACHE_TTL:
        return hit[1]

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
    prompt = PROMPT_TEMPLATE.format(
        symbol=symbol, price=current_price, interval=interval,
        trend_section=_build_trend_section(trend_context),
        indicators=ind_str, patterns=pat_str, candles=c_str,
    )

    try:
        from groq import Groq
        client = Groq(api_key=groq_key)
    except Exception as e:
        logger.error("Groq client init failed: %s", e)
        return _rule_based(symbol, current_price, indicators, patterns, trend_context)

    # Try chosen model, then fallback - each has its own block timer
    for model in [model_choice, fallback_model]:
        blocked = _model_blocked.get(model, 0)
        if time.time() < blocked:
            logger.info("Model %s blocked for %.0fs more - skipping", model, blocked - time.time())
            continue
        try:
            resp   = _call_model(client, model, SYSTEM_PROMPT, prompt)
            choice = resp.choices[0]
            parsed = _parse_json_loose(choice.message.content)
            result = _validate(parsed)

            if result is None:
                logger.warning("Model %s: unusable output (finish=%s): %r",
                               model, choice.finish_reason, (choice.message.content or "")[:300])
                continue

            result["source"] = "groq"
            result["model"]  = model
            _CACHE.clear()
            _CACHE[key] = (time.time(), result)
            logger.info("Groq analysis OK via %s", model)
            return result

        except Exception as e:
            status = getattr(e, "status_code", None)
            err_type = type(e).__name__
            err_str = str(e).lower()
            if status == 429:
                _model_blocked[model] = time.time() + 60
                logger.warning("Model %s rate-limited (429) - blocked 60s", model)
            elif status in (401, 403):
                _model_blocked[model] = time.time() + 300
                logger.error("Model %s auth error (%s) - check GROQ_API_KEY", model, status)
            elif status in (400, 404) and any(k in err_str for k in ("decommission", "not_found", "does not exist", "model_not_found", "model_decommissioned")):
                _model_blocked[model] = time.time() + 86400  # 24h - model is gone, stop retrying
                logger.error("Model %s is unavailable (%s) - blocked 24h, update GROQ_MODEL env var", model, status)
            else:
                _model_blocked[model] = time.time() + 10
                logger.warning("Model %s failed type=%s status=%s: %s", model, err_type, status, e)

    logger.warning("All Groq models unavailable - using rule-based fallback")
    return _rule_based(symbol, current_price, indicators, patterns, trend_context)


def groq_status() -> dict:
    """Return current Groq configuration state for the health endpoint."""
    key   = _get_groq_key()
    model = _get_app_setting("cfg_groq_model") or _DEFAULT_MODEL
    now   = time.time()
    return {
        "api_key_configured": bool(key),
        "api_key_hint": (key[:8] + "...") if key else None,
        "model": model,
        "fallback_model": _DEFAULT_MODEL_FALLBACK,
        "models": {
            m: {
                "blocked": now < _model_blocked.get(m, 0),
                "unblocked_in_s": max(0, round(_model_blocked.get(m, 0) - now, 1)),
            }
            for m in [model, _DEFAULT_MODEL_FALLBACK]
        },
        "cache_entries": len(_CACHE),
    }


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
            "key_levels": {
                "support":    round(price - 1.5 * atr, 1),
                "resistance": round(price + 1.5 * atr, 1),
            },
            "source": "rule_based",
        }
