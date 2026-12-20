# Algo Trader — Complete Setup Guide

A cloud-hosted Indian options trading assistant with AI-powered CE/PE suggestions,
live charts, paper trading, and backtesting. Built from scratch and deployed for free.

---

## Your Live URLs

| Service | URL |
|---|---|
| Frontend (Vercel) | https://algo-trader-vignesh-9641.vercel.app/ (see note below) |
| Backend (Render) | https://algo-trader-nd2n.onrender.com |
| Health check | https://algo-trader-nd2n.onrender.com/health |
| Grog API Key | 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 |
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
> 4. Or look for the URL ending in just `-vignesh-9641.vercel.app` (no hash)
>
> **How to confirm you are on the latest version:** The top nav shows **AlgoVicky v2**.
> If you see "AlgoTrader" or no "v2", you are on an old cached/preview URL.

---

| Feature | Description |
|---|---|
| Live Candlestick Charts | OHLCV charts with EMA20, EMA50, Bollinger Bands, VWAP overlays |
| AI Analysis | Groq (Llama 3.3 70B) suggests BUY CE or BUY PE with Entry / Target / SL |
| Chart Patterns | Hammer, Engulfing, Doji, Double Top/Bottom, Triangles and more |
| Technical Indicators | RSI, MACD, Bollinger Bands, EMA, ATR, VWAP |
| Paper Trading | Simulate trades with live MTM PnL, auto SL/Target triggers |
| Backtesting | Test RSI, MACD, EMA Crossover, BB Breakout on historical data |
| Instruments | NIFTY, BANKNIFTY, FINNIFTY, SENSEX, 20+ NSE stocks, Gold, Crude Oil |
| Options Chain | Live NSE options chain with OI, IV, LTP for CE/PE |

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

## Supported Instruments

### Indices
NIFTY, BANKNIFTY, FINNIFTY, SENSEX, MIDCPNIFTY

### Top NSE Stocks
RELIANCE, TCS, INFY, HDFCBANK, ICICIBANK, SBIN, KOTAKBANK,
AXISBANK, LT, WIPRO, BHARTIARTL, ITC, BAJFINANCE, MARUTI,
ASIANPAINT, TITAN, NESTLEIND, POWERGRID

### Commodities
GOLD, SILVER, CRUDEOIL, NATURALGAS

---

## Backtest Strategies

| Key | Strategy | Logic |
|---|---|---|
| rsi_oversold | RSI Oversold/Overbought | Buy RSI < 30, Sell RSI > 70 |
| macd_crossover | MACD Crossover | Buy on MACD cross above signal |
| ema_crossover | EMA 20/50 Crossover | Buy when EMA20 crosses above EMA50 |
| bb_breakout | Bollinger Band Breakout | Buy below lower band, Sell above upper band |

---

## Environment Variables Summary

### Backend — set in Render dashboard
```
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxx    # From console.groq.com (optional)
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

- Data delay: yfinance provides ~15 min delayed data. For paper trading only.
- NSE Options Chain: May be blocked from cloud servers due to NSE IP restrictions.
- Render free tier: Sleeps after 15 min inactivity. Solved with cron-job.org.
- SQLite on Render: Paper trades and backtest results reset on each Render redeploy.
  Export important data from the Reports page before redeploying.
- Groq free tier: 14,400 requests/day. App uses rule-based fallback if limit is hit.
- Render free tier: No expiry as long as the service is used at least once every 90 days.
- Vercel free tier: No expiry.

---

*Built December 2026 — Portable cloud-hosted Indian options trading assistant*
*GitHub: https://github.com/kjvigneshece/algo-trader*
