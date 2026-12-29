import socket
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://flashchat:flashchat_dev_password@localhost:5432/flashchat"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret: str = "dev-super-secret-change-in-production"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days
    node_id: str = socket.gethostname()

    # Ephemeral TTLs (seconds)
    presence_ttl_sec: int = 35
    typing_ttl_sec: int = 5
    offline_queue_ttl_sec: int = 60 * 60 * 24 * 30  # 30 days
    dedup_ttl_sec: int = 300

    # Cloudflare R2 / S3 presigned media storage
    s3_endpoint_url: str = ""
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    s3_bucket: str = "flashchat-media"
    s3_region: str = "auto"


settings = Settings()
