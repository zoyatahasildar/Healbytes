import os
import re
import uuid
from pathlib import Path
from typing import Tuple

from fastapi import UploadFile

from app.core.config import settings
from app.core.exceptions import BadRequestException

ALLOWED_CONTENT_TYPES = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
}

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}


def sanitize_filename(filename: str) -> str:
    base = os.path.basename(filename or "file")
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned[:150] or "file"


class LocalStorageService:
    """Modular local file storage service (replaceable with Cloudinary/S3)."""

    def __init__(self, upload_dir: str) -> None:
        self.base_dir = Path(upload_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    async def save_upload(self, file: UploadFile) -> Tuple[str, str, str, int]:
        """Validate and save an uploaded file.

        Returns:
            (original_filename, stored_filename, content_type, file_size)
        """
        original_name = sanitize_filename(file.filename or "upload")
        ext = Path(original_name).suffix.lower()
        content_type = (file.content_type or "").lower()

        if (
            (not ext and content_type not in ALLOWED_CONTENT_TYPES)
            or (ext and ext not in ALLOWED_EXTENSIONS)
            or (content_type and content_type not in ALLOWED_CONTENT_TYPES)
        ):
            raise BadRequestException(
                "Unsupported file type. Allowed formats: PDF, PNG, JPG, JPEG, WEBP."
            )

        if not ext and content_type in ALLOWED_CONTENT_TYPES:
            ext = ALLOWED_CONTENT_TYPES[content_type]
        if not content_type:
            content_type = "application/pdf" if ext == ".pdf" else f"image/{ext.lstrip('.')}"

        max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
        data = await file.read()
        size = len(data)
        if size == 0:
            raise BadRequestException("Uploaded file is empty.")
        if size > max_bytes:
            raise BadRequestException(
                f"File exceeds maximum allowed size of {settings.MAX_FILE_SIZE_MB} MB."
            )

        stored_filename = f"{uuid.uuid4().hex}{ext}"
        target_path = self.base_dir / stored_filename
        target_path.write_bytes(data)

        return original_name, stored_filename, content_type, size

    def get_file_path(self, stored_filename: str) -> Path:
        safe_name = os.path.basename(stored_filename)
        return self.base_dir / safe_name

    def delete_file(self, stored_filename: str) -> None:
        path = self.get_file_path(stored_filename)
        if path.exists() and path.is_file():
            path.unlink()


storage_service = LocalStorageService(settings.UPLOAD_DIR)
