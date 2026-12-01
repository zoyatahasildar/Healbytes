from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    message: str
    notification_type: str
    related_entity_id: Optional[int] = None
    related_entity_type: Optional[str] = None
    is_read: bool
    created_at: datetime
