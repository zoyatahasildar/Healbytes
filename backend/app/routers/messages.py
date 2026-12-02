from datetime import datetime, timedelta, timezone
from typing import Dict, List, Set

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user, get_user_from_token
from app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from app.database.session import get_db
from app.models.appointment import Appointment
from app.models.message import Message, MessageType
from app.models.notification import Notification
from app.models.user import User, UserRole
from app.schemas.common import MessageResponse as GenericMessageResponse
from app.schemas.message import (
    ConversationSummary,
    MessageContactSummary,
    MessageCreateRequest,
    MessageResponse,
)
from app.services.email_service import email_service
from app.services.notification_service import create_notification, schedule_on_main_loop

router = APIRouter(tags=["Messages & Chat"])


class ConnectionManager:
    """In-memory WebSocket connection manager keyed by conversation_id."""

    def __init__(self) -> None:
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, conversation_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.setdefault(conversation_id, set()).add(websocket)

    def disconnect(self, conversation_id: str, websocket: WebSocket) -> None:
        conns = self.active_connections.get(conversation_id)
        if conns:
            conns.discard(websocket)
            if not conns:
                self.active_connections.pop(conversation_id, None)

    async def broadcast(self, conversation_id: str, payload: dict) -> None:
        for ws in list(self.active_connections.get(conversation_id, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(conversation_id, ws)


ws_manager = ConnectionManager()


def _canonical_conversation_id(user_a: int, user_b: int) -> str:
    low, high = sorted((user_a, user_b))
    return f"conv_{low}_{high}"


def _parse_conversation_participants(conversation_id: str) -> tuple[int, int] | None:
    if conversation_id.startswith("conv_"):
        parts = conversation_id.split("_")
        if len(parts) == 3 and parts[1].isdigit() and parts[2].isdigit():
            return int(parts[1]), int(parts[2])
    return None


def _ensure_conversation_access(
    db: Session, conversation_id: str, user_id: int
) -> List[Message]:
    messages = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .all()
    )
    if messages:
        participants = {
            uid for m in messages for uid in (m.sender_id, m.receiver_id)
        }
        if user_id not in participants:
            raise ForbiddenException("You are not a participant of this conversation.")
        return messages

    parsed = _parse_conversation_participants(conversation_id)
    if parsed and user_id in parsed:
        return []

    raise NotFoundException("Conversation not found or access denied.")


def _has_messaging_relationship(db: Session, user_a_id: int, user_b_id: int) -> bool:
    appt = (
        db.query(Appointment.id)
        .filter(
            or_(
                and_(
                    Appointment.doctor_id == user_a_id,
                    Appointment.patient_id == user_b_id,
                ),
                and_(
                    Appointment.doctor_id == user_b_id,
                    Appointment.patient_id == user_a_id,
                ),
            )
        )
        .first()
    )
    return appt is not None


def _format_sender_label(user: User) -> str:
    name = (user.full_name or "").strip() or "User"
    if user.role == UserRole.DOCTOR and not name.lower().startswith("dr."):
        return f"Dr. {name}"
    return name


def _should_send_message_email(db: Session, receiver_id: int, sender_id: int) -> bool:
    cutoff = datetime.now(timezone.utc) - timedelta(
        minutes=settings.MESSAGE_EMAIL_COOLDOWN_MINUTES
    )
    recent = (
        db.query(Message.id)
        .filter(
            Message.sender_id == sender_id,
            Message.receiver_id == receiver_id,
            Message.created_at >= cutoff,
        )
        .first()
    )
    return recent is None


@router.post(
    "/messages",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Send a message to another user",
)
def send_message(
    payload: MessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    if payload.receiver_id == current_user.id:
        raise BadRequestException("Cannot send a message to yourself.")

    receiver = (
        db.query(User)
        .filter(User.id == payload.receiver_id, User.is_active.is_(True))
        .first()
    )
    if not receiver:
        raise NotFoundException("Receiver not found.")
    if not _has_messaging_relationship(db, current_user.id, receiver.id):
        raise ForbiddenException(
            "Messaging is only permitted between patients and doctors who share an appointment."
        )

    if payload.appointment_id is not None:
        appt = (
            db.query(Appointment)
            .filter(Appointment.id == payload.appointment_id)
            .first()
        )
        if not appt:
            raise NotFoundException("Referenced appointment not found.")
        if {current_user.id, receiver.id} != {appt.patient_id, appt.doctor_id}:
            raise ForbiddenException(
                "Appointment does not belong to these conversation participants."
            )

    conversation_id = payload.conversation_id or _canonical_conversation_id(
        current_user.id, receiver.id
    )
    parsed = _parse_conversation_participants(conversation_id)
    if parsed and {current_user.id, receiver.id} != set(parsed):
        raise ForbiddenException("Invalid conversation_id for these participants.")

    client_msg_id = (
        payload.client_message_id.strip() if payload.client_message_id else None
    )
    if client_msg_id:
        existing_msg = (
            db.query(Message)
            .filter(
                Message.sender_id == current_user.id,
                Message.client_message_id == client_msg_id,
            )
            .first()
        )
        if existing_msg:
            return MessageResponse.model_validate(existing_msg)

    send_email_flag = _should_send_message_email(db, receiver.id, current_user.id)
    sender_label = _format_sender_label(current_user)

    msg = Message(
        appointment_id=payload.appointment_id,
        conversation_id=conversation_id,
        sender_id=current_user.id,
        receiver_id=receiver.id,
        content=payload.content,
        message_type=payload.message_type,
        attachment_url=payload.attachment_url,
        client_message_id=client_msg_id,
    )
    db.add(msg)
    db.flush()

    create_notification(
        db=db,
        user_id=receiver.id,
        title="New Message",
        message=f"New message from {sender_label}.",
        notification_type="NEW_MESSAGE",
        related_entity_id=msg.id,
        related_entity_type="message",
    )

    db.commit()
    db.refresh(msg)

    serialized = MessageResponse.model_validate(msg).model_dump(mode="json")
    if ws_manager.active_connections.get(conversation_id):
        schedule_on_main_loop(ws_manager.broadcast(conversation_id, serialized))

    if send_email_flag:
        email_service.send_new_message_notification(
            to_email=receiver.email,
            recipient_name=receiver.full_name,
            sender_name=current_user.full_name,
            cta_path=(
                "/doctor/messages"
                if receiver.role == UserRole.DOCTOR
                else "/patient/messages"
            ),
        )

    return MessageResponse.model_validate(msg)


@router.get(
    "/messages/conversations",
    response_model=List[ConversationSummary],
    summary="List conversations for the authenticated user",
)
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ConversationSummary]:
    messages = (
        db.query(Message)
        .filter(
            or_(
                Message.sender_id == current_user.id,
                Message.receiver_id == current_user.id,
            )
        )
        .order_by(Message.created_at.desc())
        .all()
    )

    grouped: Dict[str, List[Message]] = {}
    for m in messages:
        grouped.setdefault(m.conversation_id, []).append(m)

    summaries: List[ConversationSummary] = []
    for conv_id, msgs in grouped.items():
        latest = msgs[0]
        other_id = (
            latest.receiver_id
            if latest.sender_id == current_user.id
            else latest.sender_id
        )
        other_user = db.query(User).filter(User.id == other_id).first()
        unread_count = sum(
            1
            for m in msgs
            if m.receiver_id == current_user.id and m.read_at is None
        )
        summaries.append(
            ConversationSummary(
                conversation_id=conv_id,
                other_user_id=other_id,
                other_user_name=other_user.full_name if other_user else "Unknown",
                other_user_role=other_user.role.value if other_user else "UNKNOWN",
                appointment_id=latest.appointment_id,
                last_message=latest.content,
                last_message_at=latest.created_at,
                unread_count=unread_count,
            )
        )
    return summaries


@router.get(
    "/messages/contacts",
    response_model=List[MessageContactSummary],
    summary="List eligible care-relationship contacts the authenticated user can message",
)
def list_message_contacts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[MessageContactSummary]:
    if current_user.role == UserRole.DOCTOR:
        appts = (
            db.query(Appointment)
            .filter(Appointment.doctor_id == current_user.id)
            .order_by(Appointment.created_at.desc())
            .all()
        )
        other_pairs = [(a.patient_id, a.id) for a in appts]
    else:
        appts = (
            db.query(Appointment)
            .filter(Appointment.patient_id == current_user.id)
            .order_by(Appointment.created_at.desc())
            .all()
        )
        other_pairs = [(a.doctor_id, a.id) for a in appts]

    seen: Dict[int, int] = {}
    for other_id, appt_id in other_pairs:
        if other_id not in seen:
            seen[other_id] = appt_id

    if not seen:
        return []

    users = db.query(User).filter(User.id.in_(list(seen.keys())), User.is_active.is_(True)).all()
    contacts = [
        MessageContactSummary(
            conversation_id=_canonical_conversation_id(current_user.id, u.id),
            other_user_id=u.id,
            other_user_name=u.full_name,
            other_user_role=u.role.value,
            appointment_id=seen.get(u.id),
        )
        for u in users
    ]
    contacts.sort(key=lambda c: c.other_user_name.lower())
    return contacts


@router.patch(
    "/messages/conversations/{conversation_id}/read",
    response_model=GenericMessageResponse,
    summary="Mark all unread incoming messages in a conversation as read",
)
def mark_conversation_messages_read(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GenericMessageResponse:
    msgs = _ensure_conversation_access(db, conversation_id, current_user.id)
    updated = (
        db.query(Message)
        .filter(
            Message.conversation_id == conversation_id,
            Message.receiver_id == current_user.id,
            Message.read_at.is_(None),
        )
        .update({"read_at": datetime.now(timezone.utc)}, synchronize_session=False)
    )
    incoming_msg_ids = [m.id for m in msgs if m.receiver_id == current_user.id]
    if incoming_msg_ids:
        (
            db.query(Notification)
            .filter(
                Notification.user_id == current_user.id,
                Notification.notification_type == "NEW_MESSAGE",
                Notification.related_entity_type == "message",
                Notification.related_entity_id.in_(incoming_msg_ids),
                Notification.is_read.is_(False),
            )
            .update({"is_read": True}, synchronize_session=False)
        )
    db.commit()
    return GenericMessageResponse(
        success=True,
        message=f"Marked {updated} message(s) as read.",
    )


@router.get(
    "/messages/conversations/{conversation_id}",
    response_model=ConversationSummary,
    summary="Get metadata for a specific conversation",
)
def get_conversation_detail(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationSummary:
    msgs = _ensure_conversation_access(db, conversation_id, current_user.id)
    if msgs:
        latest = msgs[-1]
        other_id = (
            latest.receiver_id
            if latest.sender_id == current_user.id
            else latest.sender_id
        )
        last_message = latest.content
        last_message_at = latest.created_at
        appointment_id = latest.appointment_id
    else:
        parsed = _parse_conversation_participants(conversation_id)
        other_id = parsed[1] if parsed[0] == current_user.id else parsed[0]
        last_message = None
        last_message_at = None
        appointment_id = None

    other_user = db.query(User).filter(User.id == other_id).first()
    unread_count = sum(
        1 for m in msgs if m.receiver_id == current_user.id and m.read_at is None
    )
    return ConversationSummary(
        conversation_id=conversation_id,
        other_user_id=other_id,
        other_user_name=other_user.full_name if other_user else "Unknown",
        other_user_role=other_user.role.value if other_user else "UNKNOWN",
        appointment_id=appointment_id,
        last_message=last_message,
        last_message_at=last_message_at,
        unread_count=unread_count,
    )


@router.get(
    "/messages/conversations/{conversation_id}/messages",
    response_model=List[MessageResponse],
    summary="Get message history for a conversation",
)
def get_conversation_messages(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[MessageResponse]:
    msgs = _ensure_conversation_access(db, conversation_id, current_user.id)
    return [MessageResponse.model_validate(m) for m in msgs]


@router.patch(
    "/messages/{message_id}/read",
    response_model=MessageResponse,
    summary="Mark a message as read by the receiver",
)
def mark_message_read(
    message_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    msg = db.query(Message).filter(Message.id == message_id).first()
    if not msg:
        raise NotFoundException("Message not found.")
    if msg.receiver_id != current_user.id:
        raise ForbiddenException("Only the message receiver can mark it as read.")

    if msg.read_at is None:
        msg.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(msg)
    return MessageResponse.model_validate(msg)


@router.websocket("/ws/chat/{conversation_id}")
async def websocket_chat(
    websocket: WebSocket,
    conversation_id: str,
    token: str = Query(...),
    db: Session = Depends(get_db),
) -> None:
    try:
        user = get_user_from_token(token, db)
        parsed = _parse_conversation_participants(conversation_id)
        if not parsed or user.id not in parsed:
            await websocket.close(code=1008)
            return
        other_id = parsed[1] if parsed[0] == user.id else parsed[0]
        other_user = (
            db.query(User)
            .filter(User.id == other_id, User.is_active.is_(True))
            .first()
        )
        if not other_user or not _has_messaging_relationship(db, user.id, other_id):
            await websocket.close(code=1008)
            return
    except Exception:
        await websocket.close(code=1008)
        return

    await ws_manager.connect(conversation_id, websocket)
    sender_label = _format_sender_label(user)
    try:
        while True:
            data = await websocket.receive_json()
            content = str(data.get("content", "")).strip()
            if not content:
                continue
            msg_type_raw = str(data.get("message_type", "TEXT")).upper()
            msg_type = (
                MessageType.FILE if msg_type_raw == "FILE" else MessageType.TEXT
            )
            attachment_url = data.get("attachment_url")
            appointment_id = data.get("appointment_id")
            raw_client_id = data.get("client_message_id")
            client_msg_id = (
                str(raw_client_id).strip()[:80]
                if isinstance(raw_client_id, str) and raw_client_id.strip()
                else None
            )

            try:
                if client_msg_id:
                    existing_msg = (
                        db.query(Message)
                        .filter(
                            Message.sender_id == user.id,
                            Message.client_message_id == client_msg_id,
                        )
                        .first()
                    )
                    if existing_msg:
                        serialized = MessageResponse.model_validate(
                            existing_msg
                        ).model_dump(mode="json")
                        await ws_manager.broadcast(conversation_id, serialized)
                        continue

                msg = Message(
                    appointment_id=appointment_id,
                    conversation_id=conversation_id,
                    sender_id=user.id,
                    receiver_id=other_id,
                    content=content,
                    message_type=msg_type,
                    attachment_url=attachment_url,
                    client_message_id=client_msg_id,
                )
                db.add(msg)
                db.flush()

                create_notification(
                    db=db,
                    user_id=other_id,
                    title="New Message",
                    message=f"New message from {sender_label}.",
                    notification_type="NEW_MESSAGE",
                    related_entity_id=msg.id,
                    related_entity_type="message",
                )
                db.commit()
                db.refresh(msg)
            except Exception:
                db.rollback()
                await websocket.send_json(
                    {"error": "Unable to persist message. Please retry."}
                )
                continue

            serialized = MessageResponse.model_validate(msg).model_dump(mode="json")
            await ws_manager.broadcast(conversation_id, serialized)
    except WebSocketDisconnect:
        ws_manager.disconnect(conversation_id, websocket)
