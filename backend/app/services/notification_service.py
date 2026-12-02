import asyncio
import logging
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import WebSocket
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.schemas.notification import NotificationResponse

logger = logging.getLogger(__name__)

_main_event_loop: Optional[asyncio.AbstractEventLoop] = None


def set_main_event_loop(loop: Optional[asyncio.AbstractEventLoop]) -> None:
    """Register the main FastAPI asyncio event loop for thread-safe WS dispatch."""
    global _main_event_loop
    _main_event_loop = loop


def schedule_on_main_loop(coro: Any) -> None:
    """Schedule an async coroutine from either an async route or a sync worker thread."""
    try:
        running = asyncio.get_running_loop()
        running.create_task(coro)
        return
    except RuntimeError:
        pass

    loop = _main_event_loop
    if loop is not None and loop.is_running():
        asyncio.run_coroutine_threadsafe(coro, loop)
    else:
        coro.close()


class NotificationConnectionManager:
    """In-memory WebSocket connection manager keyed by authenticated user_id."""

    def __init__(self) -> None:
        self.active_connections: Dict[int, Set[WebSocket]] = {}

    async def connect(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.setdefault(user_id, set()).add(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        conns = self.active_connections.get(user_id)
        if conns:
            conns.discard(websocket)
            if not conns:
                self.active_connections.pop(user_id, None)

    async def send_to_user(self, user_id: int, payload: Dict[str, Any]) -> None:
        for ws in list(self.active_connections.get(user_id, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(user_id, ws)

    def send_to_user_sync(self, user_id: int, payload: Dict[str, Any]) -> None:
        if not self.active_connections.get(user_id):
            return
        schedule_on_main_loop(self.send_to_user(user_id, payload))


notification_ws_manager = NotificationConnectionManager()


def queue_user_ws_event(db: Session, user_id: int, payload: Dict[str, Any]) -> None:
    """Queue a WebSocket event to be dispatched only if the DB transaction commits."""
    pending: List[Tuple[int, Dict[str, Any]]] = db.info.setdefault(
        "_pending_notification_events", []
    )
    pending.append((user_id, payload))


@event.listens_for(Session, "after_commit")
def _dispatch_notifications_after_commit(session: Session) -> None:
    events: List[Tuple[int, Dict[str, Any]]] = session.info.pop(
        "_pending_notification_events", []
    )
    for user_id, payload in events:
        try:
            notification_ws_manager.send_to_user_sync(user_id, payload)
        except Exception as exc:
            logger.debug("WebSocket notification dispatch skipped: %s", exc)


@event.listens_for(Session, "after_rollback")
def _clear_notifications_after_rollback(session: Session) -> None:
    session.info.pop("_pending_notification_events", None)


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str,
    related_entity_id: Optional[int] = None,
    related_entity_type: Optional[str] = None,
) -> Notification:
    """Persist a new in-app notification for a user and queue real-time push on commit."""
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

    serialized = NotificationResponse.model_validate(notification).model_dump(
        mode="json"
    )
    queue_user_ws_event(
        db,
        user_id,
        {
            "event": "notification.created",
            "notification": serialized,
        },
    )
    return notification
