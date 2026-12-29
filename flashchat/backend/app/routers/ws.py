from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..security import decode_token
from ..ws.manager import manager

router = APIRouter(tags=["ws"])


@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, token: str):
    try:
        claims = decode_token(token)
        user_id = str(claims["sub"])
        device_id = str(claims["dev"])
    except Exception:
        await ws.close(code=4401)
        return

    await manager.connect(user_id, device_id, ws)
    try:
        while True:
            frame = await ws.receive_json()
            ftype = frame.get("type")
            if ftype == "ping":
                await manager.heartbeat(user_id, device_id, ws)
            elif ftype == "msg.send":
                await manager.handle_send_message(user_id, device_id, ws, frame)
            elif ftype == "msg.ack":
                await manager.handle_ack(user_id, device_id, frame)
            elif ftype == "typing":
                await manager.handle_typing(user_id, frame)
            elif ftype == "presence.query":
                data = await manager.get_presence(frame.get("user_ids", [])[:100])
                await ws.send_json({"type": "presence.state", "users": data})
    except WebSocketDisconnect:
        await manager.disconnect(user_id, device_id)
    except Exception:
        await manager.disconnect(user_id, device_id)
