"""Per-outlet WebSocket rooms. Room key = outlet_id taken from the verified JWT."""
import json
import uuid
from collections import defaultdict

from fastapi import WebSocket


class Hub:
    def __init__(self):
        self.rooms: dict[str, set[WebSocket]] = defaultdict(set)

    async def join(self, outlet_id: uuid.UUID, ws: WebSocket):
        await ws.accept()
        self.rooms[str(outlet_id)].add(ws)

    def leave(self, outlet_id: uuid.UUID, ws: WebSocket):
        self.rooms[str(outlet_id)].discard(ws)

    async def emit(self, outlet_id: uuid.UUID, event: str, data: dict):
        msg = json.dumps({"event": event, "data": data}, default=str)
        for ws in list(self.rooms.get(str(outlet_id), ())):
            try:
                await ws.send_text(msg)
            except Exception:
                self.rooms[str(outlet_id)].discard(ws)


hub = Hub()
