from typing import List

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, get_user_from_token
from app.core.exceptions import ForbiddenException, NotFoundException
from app.database.session import get_db
from app.models.notification import Notification
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.notification import NotificationResponse
from app.services.notification_service import (
    notification_ws_manager,
    queue_user_ws_event,
)

router = APIRouter(tags=["Notifications"])


@router.get(
    "/notifications",
    response_model=List[NotificationResponse],
    summary="List all notifications for the authenticated user",
)
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[NotificationResponse]:
    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    return [NotificationResponse.model_validate(n) for n in items]


@router.get(
    "/notifications/unread",
    response_model=List[NotificationResponse],
    summary="List unread notifications for the authenticated user",
)
def list_unread_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[NotificationResponse]:
    items = (
        db.query(Notification)
        .filter(
            Notification.user_id == current_user.id,
            Notification.is_read.is_(False),
        )
        .order_by(Notification.created_at.desc())
        .all()
    )
    return [NotificationResponse.model_validate(n) for n in items]


@router.patch(
    "/notifications/read-all",
    response_model=MessageResponse,
    summary="Mark all notifications as read",
)
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    updated = (
        db.query(Notification)
        .filter(
            Notification.user_id == current_user.id,
            Notification.is_read.is_(False),
        )
        .update({"is_read": True}, synchronize_session=False)
    )
    queue_user_ws_event(
        db,
        current_user.id,
        {"event": "notifications.read_all"},
    )
    db.commit()
    return MessageResponse(
        success=True,
        message=f"Marked {updated} notification(s) as read.",
    )


@router.patch(
    "/notifications/{notification_id}/read",
    response_model=NotificationResponse,
    summary="Mark a specific notification as read",
)
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationResponse:
    notif = (
        db.query(Notification).filter(Notification.id == notification_id).first()
    )
    if not notif:
        raise NotFoundException("Notification not found.")
    if notif.user_id != current_user.id:
        raise ForbiddenException("You cannot access another user's notification.")

    notif.is_read = True
    db.flush()
    serialized = NotificationResponse.model_validate(notif).model_dump(mode="json")
    queue_user_ws_event(
        db,
        current_user.id,
        {"event": "notification.updated", "notification": serialized},
    )
    db.commit()
    db.refresh(notif)
    return NotificationResponse.model_validate(notif)


@router.delete(
    "/notifications/{notification_id}",
    response_model=MessageResponse,
    summary="Delete a notification",
)
def delete_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    notif = (
        db.query(Notification).filter(Notification.id == notification_id).first()
    )
    if not notif:
        raise NotFoundException("Notification not found.")
    if notif.user_id != current_user.id:
        raise ForbiddenException("You cannot delete another user's notification.")

    db.delete(notif)
    queue_user_ws_event(
        db,
        current_user.id,
        {"event": "notification.deleted", "notification_id": notification_id},
    )
    db.commit()
    return MessageResponse(success=True, message="Notification deleted.")


@router.websocket("/ws/notifications")
async def websocket_notifications(
    websocket: WebSocket,
    token: str = Query(...),
    db: Session = Depends(get_db),
) -> None:
    try:
        user = get_user_from_token(token, db)
        unread_count = (
            db.query(Notification)
            .filter(
                Notification.user_id == user.id,
                Notification.is_read.is_(False),
            )
            .count()
        )
    except Exception:
        await websocket.close(code=1008)
        return

    await notification_ws_manager.connect(user.id, websocket)
    try:
        await websocket.send_json(
            {
                "event": "notifications.connected",
                "user_id": user.id,
                "unread_count": unread_count,
            }
        )
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict) and data.get("type") == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        notification_ws_manager.disconnect(user.id, websocket)
    except Exception:
        notification_ws_manager.disconnect(user.id, websocket)
