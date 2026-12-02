from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.message import MessageType


class MessageCreateRequest(BaseModel):
    receiver_id: int
    content: str = Field(..., min_length=1, max_length=5000)
    appointment_id: Optional[int] = None
    conversation_id: Optional[str] = Field(default=None, max_length=120)
    message_type: MessageType = MessageType.TEXT
    attachment_url: Optional[str] = Field(default=None, max_length=500)
    client_message_id: Optional[str] = Field(default=None, max_length=80)


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    appointment_id: Optional[int] = None
    conversation_id: str
    sender_id: int
    receiver_id: int
    content: str
    message_type: MessageType
    attachment_url: Optional[str] = None
    read_at: Optional[datetime] = None
    created_at: datetime


class ConversationSummary(BaseModel):
    conversation_id: str
    other_user_id: int
    other_user_name: str
    other_user_role: str
    appointment_id: Optional[int] = None
    last_message: Optional[str] = None
    last_message_at: Optional[datetime] = None
    unread_count: int = 0


class MessageContactSummary(BaseModel):
    conversation_id: str
    other_user_id: int
    other_user_name: str
    other_user_role: str
    appointment_id: Optional[int] = None
