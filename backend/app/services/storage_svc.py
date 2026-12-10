"""File storage helper: uploads to Cloudflare R2 (or any S3-compatible bucket) when configured,
or falls back to local disk (`uploads/`) for local development."""
from pathlib import Path

from ..config import settings


def save_file(key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
    """Store bytes under `key` (e.g. '<outlet_id>/bills/<uuid>.jpg') and return a public URL."""
    if settings.s3_endpoint_url and settings.s3_access_key_id and settings.s3_secret_access_key and settings.s3_bucket:
        import boto3

        client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url,
            aws_access_key_id=settings.s3_access_key_id,
            aws_secret_access_key=settings.s3_secret_access_key,
            region_name="auto",
        )
        client.put_object(Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=content_type)
        base = settings.s3_public_url.rstrip("/")
        return f"{base}/{key}" if base else f"{settings.s3_endpoint_url.rstrip('/')}/{settings.s3_bucket}/{key}"

    target = Path(settings.upload_dir) / key
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return f"/api/uploads/{key}"
