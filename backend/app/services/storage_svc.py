"""Pluggable StorageService adapter pattern supporting Cloudinary (default), Cloudflare R2 (S3), and local disk fallback."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
import hashlib
from pathlib import Path
import time

import httpx

from ..config import settings


@dataclass
class StoredFile:
    url: str
    storage_provider: str
    object_key: str


class StorageService(ABC):
    @abstractmethod
    def upload_file(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> StoredFile:
        ...

    @abstractmethod
    def delete_file(self, object_key: str) -> bool:
        ...

    @abstractmethod
    def get_url(self, object_key: str) -> str:
        ...


class CloudinaryStorage(StorageService):
    """Cloudinary REST upload/delete adapter (no extra SDK dependency)."""

    def __init__(self, cloud_name: str, api_key: str, api_secret: str):
        self.cloud_name = cloud_name
        self.api_key = api_key
        self.api_secret = api_secret

    def _sign(self, params: dict[str, str]) -> str:
        to_sign = "&".join(f"{k}={params[k]}" for k in sorted(params)) + self.api_secret
        return hashlib.sha1(to_sign.encode("utf-8")).hexdigest()

    def upload_file(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> StoredFile:
        public_id = str(Path(key).with_suffix("")).replace("\\", "/")
        ts = str(int(time.time()))
        sig = self._sign({"public_id": public_id, "timestamp": ts})
        url = f"https://api.cloudinary.com/v1_1/{self.cloud_name}/auto/upload"
        with httpx.Client(timeout=30) as c:
            r = c.post(
                url,
                data={"api_key": self.api_key, "timestamp": ts, "public_id": public_id, "signature": sig},
                files={"file": (Path(key).name, data, content_type)},
            )
            r.raise_for_status()
            body = r.json()
        return StoredFile(
            url=body["secure_url"],
            storage_provider="cloudinary",
            object_key=body["public_id"],
        )

    def delete_file(self, object_key: str) -> bool:
        ts = str(int(time.time()))
        sig = self._sign({"public_id": object_key, "timestamp": ts})
        url = f"https://api.cloudinary.com/v1_1/{self.cloud_name}/image/destroy"
        with httpx.Client(timeout=15) as c:
            r = c.post(url, data={"api_key": self.api_key, "timestamp": ts, "public_id": object_key, "signature": sig})
            return r.status_code == 200

    def get_url(self, object_key: str) -> str:
        return f"https://res.cloudinary.com/{self.cloud_name}/image/upload/{object_key}"


class CloudflareR2Storage(StorageService):
    """Cloudflare R2 (S3-compatible) adapter via boto3."""

    def __init__(self, endpoint_url: str, access_key: str, secret_key: str, bucket: str, public_url: str = ""):
        self.endpoint_url = endpoint_url.rstrip("/")
        self.access_key = access_key
        self.secret_key = secret_key
        self.bucket = bucket
        self.public_url = public_url.rstrip("/")

    def _client(self):
        import boto3

        return boto3.client(
            "s3",
            endpoint_url=self.endpoint_url,
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
            region_name="auto",
        )

    def upload_file(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> StoredFile:
        self._client().put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)
        return StoredFile(url=self.get_url(key), storage_provider="r2", object_key=key)

    def delete_file(self, object_key: str) -> bool:
        self._client().delete_object(Bucket=self.bucket, Key=object_key)
        return True

    def get_url(self, object_key: str) -> str:
        if self.public_url:
            return f"{self.public_url}/{object_key}"
        return f"{self.endpoint_url}/{self.bucket}/{object_key}"


class LocalDiskStorage(StorageService):
    """Development fallback storing files under `uploads/`."""

    def upload_file(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> StoredFile:
        target = Path(settings.upload_dir) / key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return StoredFile(url=self.get_url(key), storage_provider="local", object_key=key)

    def delete_file(self, object_key: str) -> bool:
        target = Path(settings.upload_dir) / object_key
        if target.exists():
            target.unlink()
            return True
        return False

    def get_url(self, object_key: str) -> str:
        return f"/api/uploads/{object_key}"


def get_storage() -> StorageService:
    provider = (settings.storage_provider or "cloudinary").lower()
    if provider == "r2" and settings.s3_endpoint_url and settings.s3_access_key_id and settings.s3_secret_access_key and settings.s3_bucket:
        return CloudflareR2Storage(
            settings.s3_endpoint_url,
            settings.s3_access_key_id,
            settings.s3_secret_access_key,
            settings.s3_bucket,
            settings.s3_public_url,
        )
    if provider == "cloudinary" and settings.cloudinary_cloud_name and settings.cloudinary_api_key and settings.cloudinary_api_secret:
        return CloudinaryStorage(
            settings.cloudinary_cloud_name,
            settings.cloudinary_api_key,
            settings.cloudinary_api_secret,
        )
    return LocalDiskStorage()


def save_file(key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
    """Backwards-compatible helper returning only the normalized URL."""
    return get_storage().upload_file(key, data, content_type).url
