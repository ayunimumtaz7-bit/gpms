import asyncio
import json
import logging
from typing import Any
from fastapi import WebSocket

logger = logging.getLogger("gpms.ws")


class WebSocketManager:
    """Mengelola koneksi WebSocket aktif secara thread-safe."""

    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []
        self.loop: asyncio.AbstractEventLoop | None = None

    def set_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info("WebSocket terhubung (%d klien aktif)", len(self.active_connections))

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        logger.info("WebSocket terputus (%d klien aktif)", len(self.active_connections))

    async def broadcast_async(self, event: str, data: Any) -> None:
        if not self.active_connections:
            return
        payload = json.dumps({"event": event, "data": data}, default=str)
        dead: list[WebSocket] = []
        for ws in list(self.active_connections):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    def broadcast_threadsafe(self, event: str, data: Any) -> None:
        """Dipanggil dari background thread (paho-mqtt / watchdog) dengan aman."""
        if not self.loop or self.loop.is_closed():
            return
        asyncio.run_coroutine_threadsafe(self.broadcast_async(event, data), self.loop)


ws_manager = WebSocketManager()
