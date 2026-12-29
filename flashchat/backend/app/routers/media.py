"""Presigned URL endpoints for Cloudflare R2 / S3 encrypted media transfers."""
import uuid
import boto3
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..config import settings
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/media", tags=["media"])


def _s3_client():
    if not settings.s3_endpoint_url or not settings.s3_access_key_id:
        raise HTTPException(501, "Configure S3_ENDPOINT_URL and S3_ACCESS_KEY_ID for R2/S3 media uploads")
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        region_name=settings.s3_region,
    )


class PresignPutIn(BaseModel):
    content_type: str = "application/octet-stream"


@router.post("/presign-upload")
async def presign_upload(p: PresignPutIn, user: User = Depends(get_current_user)):
    s3 = _s3_client()
    key = f"encrypted/{user.id}/{uuid.uuid4()}.bin"
    url = s3.generate_presigned_url(
        "put_object",
        Params={"Bucket": settings.s3_bucket, "Key": key, "ContentType": p.content_type},
        ExpiresIn=300,
    )
    return {"key": key, "upload_url": url}


@router.get("/presign-download")
async def presign_download(key: str, _user: User = Depends(get_current_user)):
    s3 = _s3_client()
    url = s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.s3_bucket, "Key": key},
        ExpiresIn=600,
    )
    return {"download_url": url}
