import asyncio
import json

_subscribers: list[asyncio.Queue] = []


def publish(event_type: str, data: dict):
    """Publish event to all SSE subscribers. Must be called from the asyncio event loop thread."""
    payload = f"event: {event_type}\ndata: {json.dumps(data)}\n\n"
    dead = []
    for q in _subscribers:
        try:
            q.put_nowait(payload)
        except asyncio.QueueFull:
            dead.append(q)
    for q in dead:
        try:
            _subscribers.remove(q)
        except ValueError:
            pass


def publish_threadsafe(event_type: str, data: dict):
    """Publish from a sync/thread context (outside the event loop)."""
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            loop.call_soon_threadsafe(publish, event_type, data)
    except Exception:
        pass


async def stream():
    q: asyncio.Queue[str] = asyncio.Queue(maxsize=50)
    _subscribers.append(q)
    try:
        yield ": keepalive\n\n"
        while True:
            try:
                msg = await asyncio.wait_for(q.get(), timeout=15.0)
                yield msg
            except asyncio.TimeoutError:
                yield ": keepalive\n\n"
    finally:
        try:
            _subscribers.remove(q)
        except ValueError:
            pass
