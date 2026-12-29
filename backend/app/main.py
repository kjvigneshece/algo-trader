from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio, logging
from app.database import init_db
from app.routes import market, analysis, trading, backtest, algo, settings, events
from app.broker.data_feed import get_quote_async

logging.basicConfig(level=logging.INFO)

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield

app = FastAPI(title="Algo Trader", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(market.router)
app.include_router(analysis.router)
app.include_router(trading.router)
app.include_router(backtest.router)
app.include_router(algo.router)
app.include_router(settings.router)
app.include_router(events.router)

class WsManager:
    def __init__(self): self.conns: dict = {}
    async def connect(self, ws, sym): await ws.accept(); self.conns.setdefault(sym,[]).append(ws)
    def disconnect(self, ws, sym):
        self.conns[sym] = [c for c in self.conns.get(sym,[]) if c != ws]

mgr = WsManager()

@app.websocket("/ws/quote/{symbol}")
async def ws_quote(ws: WebSocket, symbol: str):
    await mgr.connect(ws, symbol)
    try:
        while True:
            q = await get_quote_async(symbol)
            if "error" not in q:
                await ws.send_json(q)
            await asyncio.sleep(5)
    except (WebSocketDisconnect, Exception):
        mgr.disconnect(ws, symbol)

@app.get("/health")
async def health(): return {"status": "ok"}

@app.get("/api/health/groq")
async def groq_health():
    from app.analysis.ai_engine import groq_status
    return groq_status()

@app.get("/api/health/groq-models")
async def groq_models():
    import httpx
    from app.analysis.ai_engine import _GROQ_KEY
    if not _GROQ_KEY:
        return {"error": "GROQ_API_KEY not set"}
    async with httpx.AsyncClient() as client:
        r = await client.get(
            "https://api.groq.com/openai/v1/models",
            headers={"Authorization": f"Bearer {_GROQ_KEY}"},
            timeout=10,
        )
    data = r.json()
    models = [m["id"] for m in data.get("data", [])]
    return {"models": sorted(models)}
