from typing import Optional

from sqlalchemy.orm import Session

from app.models.notification import Notification


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str,
    related_entity_id: Optional[int] = None,
    related_entity_type: Optional[str] = None,
) -> Notification:
    """Persist a new in-app notification for a user."""
    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        notification_type=notification_type,
        related_entity_id=related_entity_id,
        related_entity_type=related_entity_type,
        is_read=False,
    )
    db.add(notification)
    db.flush()
    return notification
