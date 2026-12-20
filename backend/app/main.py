from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio, logging, os
import httpx
from app.database import init_db
from app.routes import market, analysis, trading, backtest
from app.broker.data_feed import get_quote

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
            await ws.send_json(get_quote(symbol))
            await asyncio.sleep(5)
    except (WebSocketDisconnect, Exception):
        mgr.disconnect(ws, symbol)

@app.get("/health")
async def health(): return {"status": "ok"}


# ---- TEMPORARY: remove after you've fixed the Groq model/key issue ----
@app.get("/api/debug/groq")
async def debug_groq():
    key = os.getenv("GROQ_API_KEY", "")
    if not key:
        return {"ok": False, "error": "GROQ_API_KEY is not set on this server"}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get(
                "https://api.groq.com/openai/v1/models",
                headers={"Authorization": f"Bearer {key}"},
            )
    except Exception as e:
        return {"ok": False, "error": f"Could not reach Groq: {e}"}
    info = {
        "ok": r.status_code == 200,
        "status": r.status_code,
        "key_prefix_ok": key.startswith("gsk_"),
        "key_length": len(key),
        "configured_model": os.getenv("GROQ_MODEL", "(GROQ_MODEL not set, using code default)"),
    }
    if r.status_code == 200:
        info["models"] = sorted(m["id"] for m in r.json().get("data", []))
    else:
        info["error"] = r.text[:300]
    return info
