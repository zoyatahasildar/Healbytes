from typing import Any, Optional
from pydantic import BaseModel


class MessageResponse(BaseModel):
    success: bool = True
    message: str
    data: Optional[Any] = None
