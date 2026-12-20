# AlgoVicky — Complete Setup Guide

A cloud-hosted Indian options trading assistant with AI-powered CE/PE suggestions,
live charts, paper trading, and backtesting. Built from scratch and deployed for free.

---

## Your Live URLs

| Service | URL |
|---|---|
| Frontend (Vercel) | https://algo-trader-vignesh-9641.vercel.app/ (see note below) |
| Backend (Render) | https://algo-trader-nd2n.onrender.com |
| Health check | https://algo-trader-nd2n.onrender.com/health |
| Groq API Key | (set in Render env — do not commit to git) |
| GitHub repo | https://github.com/kjvigneshece/algo-trader |
| render dashboard | https://dashboard.render.com/project/prj-dcj6un4s728c73ckjkgg |
| vercel dashboard | https://vercel.com/vignesh-9641/algo-trader |

---

> **Important — Vercel URL:**
> Each Vercel deployment gets a unique URL. The URL with the random hash
> (e.g. `algo-trader-8s3hmafy4-...vercel.app`) is frozen at one old build.
> To always see the latest version:
> 1. Go to https://vercel.com/vignesh-9641/algo-trader
> 2. Open the latest deployment (green "Production" badge)
> 3. Click "Visit" to open it — bookmark THAT URL
>
> **How to confirm you are on the latest version:** The top nav shows **AlgoVicky v2**.

---

## What Was Built

| Feature | Description |
|---|---|
| Live Candlestick Charts | OHLCV charts with EMA20, EMA50, Bollinger Bands, VWAP overlays |
| Multi-TF AI Analysis | Groq (Llama 3.3 70B) fetches 1H trend + entry interval, suggests BUY CE/PE |
| Chart Patterns | Hammer, Shooting Star, Engulfing, Doji, Morning/Evening Star, Double Top/Bottom, Triangles |
| Technical Indicators | RSI, MACD, Bollinger Bands, EMA20/50/200, ATR, VWAP |
| Paper Trading | Simulate trades with live MTM PnL, auto SL/Target triggers |
| Backtesting | Test RSI, MACD, EMA Crossover, BB Breakout on historical data |
| Symbol Search | 90+ NSE stocks/indices/commodities; default suggestions on click |
| Options Chain | Live NSE options chain with OI, IV, LTP, PCR, Max Pain |
| Commodity Prices | Gold, Silver, Crude Oil (WTI→INR), Natural Gas — live MCX-equivalent |

---

## Tech Stack

### Backend
- FastAPI — Python web framework
- SQLite + SQLAlchemy (async) — Paper trade and backtest storage
- yfinance — Live and historical market data (NSE/BSE)
- Groq API — Free AI (Llama 3.3 70B) for CE/PE analysis
- pandas + numpy — Technical indicator calculations
- nsepython — NSE options chain data
- WebSocket — Live quote streaming

### Frontend
- React + TypeScript + Vite
- TradingView Lightweight Charts v4 — Candlestick charts
- Tailwind CSS — Dark theme styling
- Zustand — State management
- Axios — API calls

### Deployment (All Free, No Expiry)
- GitHub — Source code hosting
- Render.com — Backend (Python/FastAPI), free tier
- Vercel — Frontend (React), free tier
- cron-job.org — Keep Render alive during market hours

---

## Project Structure

```
algo-trader/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + WebSocket
│   │   ├── config.py            # Settings (env vars)
│   │   ├── database.py          # SQLAlchemy async setup
│   │   ├── models.py            # PaperOrder, BacktestResult models
│   │   ├── broker/
│   │   │   ├── data_feed.py     # yfinance market data
│   │   │   └── options_chain.py # NSE options chain
│   │   ├── analysis/
│   │   │   ├── indicators.py    # RSI, MACD, BB, EMA, VWAP, ATR
│   │   │   ├── patterns.py      # Candlestick + chart pattern detection
│   │   │   └── ai_engine.py     # Groq AI analysis
│   │   ├── trading/
│   │   │   ├── paper_engine.py  # Paper trading logic
│   │   │   └── backtest.py      # Backtesting engine
│   │   └── routes/
│   │       ├── market.py        # /api/market/* endpoints
│   │       ├── analysis.py      # /api/analysis/* endpoints
│   │       ├── trading.py       # /api/trade/* endpoints
│   │       └── backtest.py      # /api/backtest/* endpoints
│   ├── requirements.txt
│   ├── runtime.txt              # 3.11.9
│   ├── .python-version          # 3.11.9
│   └── Procfile
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   ├── vite-env.d.ts        # Vite type declarations (fixes import.meta.env)
│   │   ├── types/index.ts
│   │   ├── store/index.ts       # Zustand state
│   │   ├── hooks/
│   │   │   ├── useMarketData.ts
│   │   │   └── useOrders.ts
│   │   ├── components/
│   │   │   ├── Chart/LiveChart.tsx
│   │   │   ├── Analysis/AIPanel.tsx
│   │   │   ├── Orders/OrderBook.tsx
│   │   │   ├── Orders/PnLDashboard.tsx
│   │   │   ├── Screener/InstrumentSelector.tsx
│   │   │   └── Backtest/BacktestPanel.tsx
│   │   └── pages/
│   │       ├── Dashboard.tsx
│   │       └── Reports.tsx
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── tsconfig.json            # includes "types": ["vite/client"]
│   └── vercel.json
├── render.yaml                  # Render deployment config
└── SETUP_GUIDE.md               # This file
```

---

## Step-by-Step: How This Was Built

### Step 1 — Accounts Created (All Free)

| Account | URL | Used For |
|---|---|---|
| GitHub | github.com/kjvigneshece | Code hosting |
| Render | render.com | Backend hosting |
| Vercel | vercel.com | Frontend hosting |
| Groq (optional) | console.groq.com | AI API key |
| cron-job.org | cron-job.org | Keep backend alive |

---

### Step 2 — Code Generated Locally

All 47 files were written to:
```
C:\Users\C5348662\AppData\Local\algo-trader\
```

NOTE: AppData\Local was chosen because the SAP OneDrive path
(C:\Users\C5348662\OneDrive - SAP SE\GIT\REPO) had disk quota issues.
AppData\Local is not synced to OneDrive so no quota problems.

---

### Step 3 — Git Repository Setup

```bash
cd /c/Users/C5348662/AppData/Local/algo-trader
git init
git add .
git commit -m "Initial commit: algo-trader app"
git remote add origin https://github.com/kjvigneshece/algo-trader.git
git branch -M main
git push -u origin main
```

Authentication: Used a GitHub Personal Access Token (PAT) as the password.
To generate: GitHub -> Settings -> Developer settings ->
Personal access tokens -> Tokens (classic) -> Generate with "repo" scope.

---

### Step 4 — Backend Deployed on Render.com

Settings used:

| Setting | Value |
|---|---|
| Service type | Web Service |
| Repository | kjvigneshece/algo-trader |
| Branch | main |
| Root Directory | backend |
| Build Command | pip install --prefer-binary -r requirements.txt |
| Start Command | uvicorn app.main:app --host 0.0.0.0 --port $PORT |
| Instance Type | Free |

Environment Variables added in Render dashboard:

| Key | Value |
|---|---|
| GROQ_API_KEY | (your Groq API key — optional) |

---

### Step 5 — Frontend Deployed on Vercel

Settings used:

| Setting | Value |
|---|---|
| Repository | kjvigneshece/algo-trader |
| Branch | main |
| Root Directory | frontend |
| Framework Preset | Vite (auto-detected) |

Environment Variables added in Vercel dashboard:

| Key | Value |
|---|---|
| VITE_API_URL | https://your-render-url.onrender.com |

---

### Step 6 — Keep Backend Alive (cron-job.org)

Render free tier sleeps after 15 minutes of inactivity.
Set up once — runs automatically every weekday during market hours.

Settings used at cron-job.org:

| Setting | Value |
|---|---|
| URL | https://your-render-url.onrender.com/health |
| Schedule | Every 14 minutes |
| Execution days | Monday to Friday only |
| Execution time | 08:45 to 15:45 IST |

---

## Errors Faced and Fixes Applied

### Error 1 — pandas metadata-generation-failed
Cause: scipy and pandas-ta required C compilation on Render build environment.
Fix: Removed unused packages scipy and pandas-ta from requirements.txt.

### Error 2 — pydantic-core metadata-generation-failed (Rust compilation error)
Cause: Render defaulted to Python 3.14 which had no pre-built wheels for pydantic-core.
Fix:
- Changed runtime.txt from "python-3.11.9" (Heroku format) to "3.11.9" (Render format)
- Added backend/.python-version file with "3.11.9"
- Added render.yaml with buildCommand using --prefer-binary flag
- Unpinned pydantic to >=2.10.0 to allow latest version with Python 3.14 wheels

### Error 3 — TypeScript: Property env does not exist on type ImportMeta
Cause: Missing Vite type declarations in TypeScript config.
Fix:
- Created frontend/src/vite-env.d.ts with: /// reference types="vite/client"
- Added "types": ["vite/client"] to frontend/tsconfig.json compilerOptions

### Error 4 — ModuleNotFoundError: No module named websockets.asyncio
Cause: websockets==12.0 was pinned but latest yfinance requires websockets>=13.0
which introduced the asyncio subpackage.
Fix: Changed websockets==12.0 to websockets>=13.0 in requirements.txt.

### Error 5 — Vercel Git configuration error (email mismatch)
Cause: Git commit email did not match the personal GitHub account email.
Fix: Configured git email to match the GitHub account and re-pushed.

---

## Logical Changes Log

All improvements made after the initial build, in chronological order.

### Change 1 — Branding, Reports tab, Mobile layout (Dec 19 2026)
- Renamed AlgoTrader → **AlgoVicky** in App.tsx and index.html
- Reports tab added to top nav — visible on web and mobile
- Mobile AI Analysis panel fixed: accessible via tab switcher

### Change 2 — Symbol search fix (Dec 19 2026)
- Added `encodeURIComponent`, `.trim().toUpperCase()`, array guard on response
- Fixed "search not working" issue

### Change 3 — Commodity prices in INR (Dec 19 2026)
- Added `get_usd_inr()` with 5-min cache using `USDINR=X` yfinance ticker
- Added `to_inr()`: Gold (USD/troy oz → INR/10g), Silver (→ INR/kg), CrudeOil/NatGas (→ INR direct)
- Initially used BZ=F (Brent). Corrected to **CL=F (WTI)** because MCX tracks NYMEX WTI.
  Brent adds ~$7-8 premium (~600 INR overshoot vs Zerodha).

### Change 4 — ATR minimum fix (Dec 19 2026)
- Raw ATR on 5m NIFTY was 2-3 pts → targets of only +5 pts
- Fixed: `atr = max(raw_atr, price * 0.005)` — minimum 0.5% of price
- Result: NIFTY 5m targets/SL now 100-150 pt range

### Change 5 — Auto-refresh + Options Chain (Dec 19 2026)
- WebSocket quote: every 5 seconds
- Chart candles: every 10 seconds; AI analysis: every 60 seconds
- Added OptionsChain component: ±8 strikes from ATM, PCR, Max Pain,
  expiry selector, one-click paper trade CE/PE, 30-second auto-refresh

### Change 6 — cron-job.org keep-alive (Dec 19 2026)
- Render free tier sleeps after 15 min inactivity
- cron-job.org hits /health every 14 min, Mon–Fri 08:45–15:45 IST
- Cron expression: `*/14 * * * *` with day/time restriction in cron-job.org UI

### Change 7 — Search bar in header + 90+ stocks (Dec 20 2026)
- Removed left instruments panel from Trade tab
- Compact inline search bar added to header; default suggestions on focus:
  4 indices + 5 top stocks + 3 commodities
- Expanded NSE_SYMBOLS from 23 → 90+ stocks (see Supported Instruments section)

### Change 8 — PnL moved to Reports-only (Dec 20 2026)
- Removed PnLDashboard from Trade tab (was duplicated)
- PnL summary remains only in the Reports tab

### Change 9 — Mobile layout: stacked, scrollable (Dec 20 2026)
- Chart fills full width at fixed landscape height (h-52 / ~208px) at top
- AI Analysis panel directly below chart (h-80)
- Orders section below AI — everything scrolls vertically
- Intervals in a horizontally scrollable row between header and chart
- Mobile and desktop are now fully separate layouts (no shared conditional logic)
- **Reports page** fixed: `h-full overflow-y-auto` (was `min-h-screen`, clipped by parent)

### Change 10 — Multi-timeframe AI analysis (Dec 20 2026)
- For 1m/5m/15m/30m: analysis route fetches **1H candles in parallel** (`asyncio.gather`)
- For 1h interval: fetches 1D in parallel
- 1H trend (EMA50 position, RSI, MACD) anchors CE/PE direction
- **Switching 5m → 15m → 30m no longer flips the recommendation**
  because the 1H direction stays consistent
- Higher-TF patterns labelled [1H] and merged into the pattern list

### Change 11 — Improved AI prompt + reasoning (Dec 20 2026)
- Prompt now shows Higher-Timeframe Trend section above indicators
- AI instructed to name every detected pattern and explain what each signals
- Reasoning expanded to 3-4 sentences: patterns → trend → direction → risk
- Rule-based fallback also weighs 1H trend (±3 pts vs current-interval ±1-2 pts)
- `GROQ_MODEL` env var allows changing the AI model in Render without a code push

### Change 12 — 10 built-in strategies + Custom AI Strategy backtest (Dec 20 2026)

Built-in strategies (expanded from 4 to 10):
- RSI Oversold/Overbought (original)
- MACD Crossover (original)
- EMA 20/50 Crossover (original)
- Bollinger Band Breakout (original)
- **VWAP Crossover** — buy when price crosses above cumulative VWAP
- **EMA 9/21 Crossover** — faster crossover for intraday
- **RSI + MACD Combined** — both must confirm (fewer false signals)
- **Stochastic Crossover** — %K/%D crossover in oversold/overbought zones
- **Supertrend (ATR)** — ATR-band trend direction flip (period 10, multiplier 3)
- **ADX Trend Filter** — only trade when ADX > 25 with +DI/-DI crossover

Custom AI Strategy tab:
- Describe strategy in plain English (e.g. "Buy when RSI < 35 and above VWAP")
- Groq AI parses it into structured buy/sell conditions (left/op/right format)
- Conditions evaluated row-by-row on full OHLCV + all indicator data
- Returns standard backtest stats (win rate, PnL, Sharpe, drawdown)
- Shows AI interpretation: strategy name, explanation, exact conditions used
- 5 example strategies as clickable templates
- Requires GROQ_API_KEY set in Render environment

---

## API Endpoints Reference

### Market Data
```
GET /api/market/ohlcv/{symbol}?interval=5m    # Candlestick data
GET /api/market/quote/{symbol}                # Live quote
GET /api/market/search?q=NIFTY                # Symbol search
GET /api/market/options/{symbol}              # NSE options chain
```

### AI Analysis
```
GET /api/analysis/{symbol}?interval=5m        # Indicators + patterns + AI suggestion
```

### Paper Trading
```
POST   /api/trade/order                       # Place paper order
PUT    /api/trade/order/{id}/close            # Close order
DELETE /api/trade/order/{id}                  # Cancel order
GET    /api/trade/orders/open                 # Open positions
GET    /api/trade/orders/today                # Todays trades
GET    /api/trade/pnl                         # PnL summary
```

### Backtesting
```
POST /api/backtest/run                        # Run backtest
GET  /api/backtest/strategies                 # Available strategies
GET  /api/backtest/history                    # Past results
```

### WebSocket
```
WS /ws/quote/{symbol}                         # Live quote stream (every 5 seconds)
```

---

## Supported Instruments (90+)

### Indices
NIFTY, BANKNIFTY, FINNIFTY, SENSEX, MIDCPNIFTY

### Technology
TCS, INFY, WIPRO, HCLTECH, TECHM, LTIM, MPHASIS, PERSISTENT, COFORGE

### Banking & Finance
HDFCBANK, ICICIBANK, SBIN, KOTAKBANK, AXISBANK, BAJFINANCE, BAJAJFINSV,
INDUSINDBK, FEDERALBNK, BANDHANBNK, IDFCFIRSTB, PNB, CANBK, BANKBARODA

### Energy
RELIANCE, ONGC, BPCL, IOC, NTPC, POWERGRID, COALINDIA, TATAPOWER,
ADANIENT, ADANIPORTS, ADANIGREEN

### Auto
MARUTI, TATAMOTORS, BAJAJ-AUTO, HEROMOTOCO, EICHERMOT, M&M, TVSMOTOR, ASHOKLEY

### Pharma & Healthcare
SUNPHARMA, DRREDDY, CIPLA, DIVISLAB, APOLLOHOSP, LUPIN, AUROPHARMA, TORNTPHARM

### FMCG & Consumer
HINDUNILVR, ITC, NESTLEIND, BRITANNIA, TATACONSUM, DABUR, MARICO, COLPAL

### Metals & Materials
TATASTEEL, JSWSTEEL, HINDALCO, VEDL, SAIL, NMDC

### Cement & Construction
ULTRACEMCO, GRASIM, SHREECEM, AMBUJACEM, ACC, LT

### Others
ASIANPAINT, TITAN, BHARTIARTL, ZOMATO, IRCTC, HAL, BEL, LTTS, DMART,
PIDILITIND, BERGEPAINT, GODREJCP, TRENT, DIXON, ASTRAL, POLYCAB

### Commodities (MCX-equivalent INR prices)
| Symbol | Source | Formula |
|---|---|---|
| GOLD | GC=F (USD/troy oz) | × USDINR ÷ 3.11035 → INR/10g |
| SILVER | SI=F (USD/troy oz) | × USDINR × 32.1507 → INR/kg |
| CRUDEOIL | CL=F NYMEX WTI | × USDINR → INR/barrel |
| NATURALGAS | NG=F (USD/MMBtu) | × USDINR → INR/MMBtu |

---

## Backtest Strategies

| Key | Strategy | Logic |
|---|---|---|
| rsi_oversold | RSI Oversold/Overbought | Buy RSI < 30, Sell RSI > 70 |
| macd_crossover | MACD Crossover | Buy on MACD cross above signal |
| ema_crossover | EMA 20/50 Crossover | Buy when EMA20 crosses above EMA50 |
| bb_breakout | Bollinger Band Breakout | Buy below lower band, Sell above upper band |
| vwap_crossover | VWAP Crossover | Buy when price crosses above VWAP |
| ema_9_21 | EMA 9/21 Crossover | Buy when EMA9 crosses above EMA21 |
| rsi_macd | RSI + MACD Combined | Both RSI < 45 AND MACD bullish for buy |
| stochastic | Stochastic Crossover | %K crosses above %D below 80 |
| supertrend | Supertrend (ATR) | Buy on bullish flip (period 10, mult 3) |
| adx_trend | ADX Trend Filter | ADX > 25 with +DI/-DI crossover + EMA filter |

---

## Environment Variables Summary

### Backend — set in Render dashboard
```
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxx    # From console.groq.com (optional)
GROQ_MODEL=llama-3.3-70b-versatile       # Override AI model without code change (optional)
```

### Frontend — set in Vercel dashboard
```
VITE_API_URL=https://algo-trader-xxxx.onrender.com
```

---

## How to Redeploy After Any Code Change

```bash
cd /c/Users/C5348662/AppData/Local/algo-trader
# Make your changes to any file
git add .
git commit -m "describe your change"
git push
# Render and Vercel both auto-deploy on every push — no manual steps needed
```

---

## Running Locally (If Needed on Another Machine)

### Prerequisites
- Python 3.11+
- Node.js 18+
- Git

### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env and add: GROQ_API_KEY=your_key
uvicorn app.main:app --reload
# Runs at http://localhost:8000
```

### Frontend
```bash
cd frontend
npm install
echo "VITE_API_URL=http://localhost:8000" > .env.local
npm run dev
# Runs at http://localhost:5173
```

---

## Important Notes

- **Data delay**: yfinance provides ~15 min delayed data. For paper trading only, not live scalping.
- **NSE Options Chain**: May be blocked from cloud servers due to NSE IP restrictions.
  If blocked, the Options Chain panel shows a friendly error; use AI Analysis instead.
- **Render free tier**: Sleeps after 15 min inactivity. Solved with cron-job.org.
- **SQLite on Render**: Paper trades and backtest results reset on each Render redeploy.
  Export important data from the Reports page before redeploying.
- **Groq free tier**: 14,400 requests/day. App uses rule-based fallback if limit is hit.
- **Render free tier**: No expiry as long as the service is used at least once every 90 days.
- **Vercel free tier**: No expiry.
- **Commodity prices**: Approximate MCX-equivalent. Small residual gap vs Zerodha is normal
  (different contract months, exchange premiums, MCX basis risk).
- **API key security**: Never commit the real GROQ_API_KEY to git. Set it only in the
  Render dashboard under Environment Variables.

---

*AlgoVicky — Portable cloud-hosted Indian options trading assistant*
*Built December 2026 | GitHub: https://github.com/kjvigneshece/algo-trader*
