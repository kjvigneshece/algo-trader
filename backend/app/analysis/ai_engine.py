import logging
from app.config import settings

logger = logging.getLogger(__name__)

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


def analyze_with_groq(symbol, current_price, interval, indicators, patterns, candles) -> dict:
    if not settings.groq_api_key:
        return _rule_based(symbol, current_price, indicators, patterns)
    try:
        from groq import Groq
        import json
        client = Groq(api_key=settings.groq_api_key)
        ind_str = "\n".join(f"- {k}: {v}" for k, v in indicators.items() if not isinstance(v, list) and v is not None)
        pat_str = "\n".join(f"- {p['name']} ({p['type']}): {p['description']}" for p in patterns) or "None detected"
        c_str = "\n".join(f"{c['open']}|{c['high']}|{c['low']}|{c['close']}" for c in candles[-10:])
        prompt = PROMPT_TEMPLATE.format(symbol=symbol, price=current_price, interval=interval,
                                         indicators=ind_str, patterns=pat_str, candles=c_str)
        resp = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role":"system","content":SYSTEM_PROMPT},{"role":"user","content":prompt}],
            temperature=0.1, max_tokens=512,
        )
        content = resp.choices[0].message.content.strip()
        if "```" in content:
            content = content.split("```")[1].replace("json","").strip()
        result = json.loads(content)
        result["source"] = "groq"
        return result
    except Exception as e:
        logger.warning(f"Groq failed: {e}")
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
