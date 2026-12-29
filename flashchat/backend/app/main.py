from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .db import Base, engine
from .routers import auth, contacts, media, ws
from .ws.manager import manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await manager.start_pubsub_listener()
    yield
    await manager.stop_pubsub_listener()


app = FastAPI(title="FlashChat Store-and-Delete Gateway", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (auth.router, contacts.router, media.router, ws.router):
    app.include_router(router)


@app.get("/health")
async def health():
    return {"ok": True}
