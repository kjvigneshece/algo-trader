import json
import logging
import os
import re
import time

from app.config import settings

logger = logging.getLogger(__name__)

# Change the model on Render (Environment -> GROQ_MODEL) without touching code.
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")

# --- free-tier protection -------------------------------------------------
_CACHE: dict = {}          # key -> (timestamp, result)
_CACHE_TTL = 300           # seconds; one analysis per candle is plenty
_blocked_until = 0.0       # cooldown after a 429 or other Groq failure

SYSTEM_PROMPT = """You are an expert Indian options trader specializing in NSE/BSE markets.
Given OHLCV data, indicators, and detected chart patterns, provide a trading suggestion.
Always respond in valid JSON format only — no other text."""

PROMPT_TEMPLATE = """Analyze this Indian market data:

Symbol: {symbol}
Current Price: {price}
Interval: {interval}

Indicators:
{indicators}

Detected Patterns:
{patterns}

Last 10 candles (open|high|low|close):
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
  "reasoning": "<2-3 sentences>",
  "key_levels": {{"support": <number>, "resistance": <number>}}
}}"""


def _parse_json_loose(raw):
    """Return a dict from model output, tolerating code fences / extra text. None if impossible."""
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
    """Check the model's answer is complete and internally sensible. None if not."""
    try:
        if not isinstance(r, dict) or r.get("direction") not in ("CE", "PE"):
            return None
        for k in ("entry", "target", "stop_loss"):
            r[k] = float(r[k])
        e, t, s = r["entry"], r["target"], r["stop_loss"]
        # CE needs target above entry above stop; PE is the reverse
        if r["direction"] == "CE" and not (t > e > s):
            return None
        if r["direction"] == "PE" and not (t < e < s):
            return None
        r["confidence"] = max(0, min(100, int(float(r.get("confidence", 50)))))
        # don't trust the model's arithmetic
        r["risk_reward"] = round(abs(t - e) / max(abs(s - e), 0.01), 2)
        trend = str(r.get("trend", "")).upper()
        if trend not in ("BULLISH", "BEARISH", "NEUTRAL"):
            trend = "BULLISH" if r["direction"] == "CE" else "BEARISH"
        r["trend"] = trend
        kl = r.get("key_levels") or {}
        r["key_levels"] = {"support": float(kl["support"]), "resistance": float(kl["resistance"])}
        r["reasoning"] = str(r.get("reasoning", ""))[:600]
        return r
    except (KeyError, TypeError, ValueError):
        return None


def _cache_key(symbol, interval, candles):
    last = candles[-1] if candles else {}
    ts = last.get("time") or last.get("timestamp") or last.get("datetime") or last.get("date")
    if ts is None:
        ts = int(time.time() // 120)   # no timestamp field: refresh every ~2 minutes
    return (symbol, interval, str(ts))


def analyze_with_groq(symbol, current_price, interval, indicators, patterns, candles) -> dict:
    global _blocked_until

    if not settings.groq_api_key:
        return _rule_based(symbol, current_price, indicators, patterns)

    key = _cache_key(symbol, interval, candles)
    hit = _CACHE.get(key)
    if hit and time.time() - hit[0] < _CACHE_TTL:
        return hit[1]

    if time.time() < _blocked_until:
        return _rule_based(symbol, current_price, indicators, patterns)

    try:
        from groq import Groq
        client = Groq(api_key=settings.groq_api_key)
        ind_str = "\n".join(f"- {k}: {v}" for k, v in indicators.items()
                            if not isinstance(v, list) and v is not None)
        pat_str = "\n".join(f"- {p['name']} ({p['type']}): {p['description']}"
                            for p in patterns) or "None detected"
        c_str = "\n".join(f"{c['open']}|{c['high']}|{c['low']}|{c['close']}" for c in candles[-10:])
        prompt = PROMPT_TEMPLATE.format(symbol=symbol, price=current_price, interval=interval,
                                        indicators=ind_str, patterns=pat_str, candles=c_str)

        resp = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[{"role": "system", "content": SYSTEM_PROMPT},
                      {"role": "user", "content": prompt}],
            temperature=0.1,
            max_tokens=2000,                              # was 512: reasoning tokens ate it all
            response_format={"type": "json_object"},      # remove if Groq returns a 400 for this
            extra_body={"reasoning_effort": "low"},       # remove if Groq returns a 400 for this
        )
        choice = resp.choices[0]
        raw = choice.message.content
        parsed = _parse_json_loose(raw)
        result = _validate(parsed)
        if result is None:
            logger.warning("Groq output unusable (finish_reason=%s): %r",
                           choice.finish_reason, (raw or "")[:500])
            _blocked_until = time.time() + 30      # don't hammer on repeated bad output
            return _rule_based(symbol, current_price, indicators, patterns)

        result["source"] = "groq"
        _CACHE.clear()                              # keep only the latest candle's result
        _CACHE[key] = (time.time(), result)
        return result

    except Exception as e:
        status = getattr(e, "status_code", None)
        logger.warning(f"Groq failed: {e}")
        _blocked_until = time.time() + (60 if status == 429 else 30)
        return _rule_based(symbol, current_price, indicators, patterns)


def _rule_based(symbol, price, indicators, patterns) -> dict:
    bull, bear = 0, 0
    if indicators.get("rsi"):
        if indicators["rsi"] < 40: bull += 2
        elif indicators["rsi"] > 60: bear += 2
    if indicators.get("macd_crossover"): bull += 3
    if indicators.get("macd_crossunder"): bear += 3
    if indicators.get("price_above_ema20"): bull += 1
    else: bear += 1
    if indicators.get("price_above_ema50"): bull += 1
    else: bear += 1
    for p in patterns:
        if p["type"] == "bullish": bull += 2
        elif p["type"] == "bearish": bear += 2
    total = bull + bear or 1
    # Ensure ATR is at least 0.5% of price so targets are meaningful for index options
    raw_atr = indicators.get("atr") or 0
    atr = max(raw_atr, price * 0.005)
    if bull >= bear:
        entry, tgt, sl = price, round(price+2*atr,1), round(price-atr,1)
        conf = int(min(70, 40+(bull/total)*50))
        return {"direction":"CE","entry":entry,"target":tgt,"stop_loss":sl,"confidence":conf,
                "risk_reward":round(abs(tgt-entry)/max(abs(sl-entry),0.01),2),"trend":"BULLISH",
                "reasoning":f"Bullish bias. RSI={indicators.get('rsi','N/A')}. Score {bull} vs {bear}.",
                "key_levels":{"support":round(price-1.5*atr,1),"resistance":round(price+1.5*atr,1)},"source":"rule_based"}
    else:
        entry, tgt, sl = price, round(price-2*atr,1), round(price+atr,1)
        conf = int(min(70, 40+(bear/total)*50))
        return {"direction":"PE","entry":entry,"target":tgt,"stop_loss":sl,"confidence":conf,
                "risk_reward":round(abs(tgt-entry)/max(abs(sl-entry),0.01),2),"trend":"BEARISH",
                "reasoning":f"Bearish bias. RSI={indicators.get('rsi','N/A')}. Score {bear} vs {bull}.",
                "key_levels":{"support":round(price-1.5*atr,1),"resistance":round(price+1.5*atr,1)},"source":"rule_based"}
