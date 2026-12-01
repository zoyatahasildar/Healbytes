import secrets

from app.core.config import settings


def generate_meeting_link(appointment_id: int) -> str:
    """Generate a unique, non-guessable virtual consultation meeting URL."""
    token = secrets.token_urlsafe(10)
    base_url = settings.MEETING_BASE_URL.rstrip("/")
    room_name = f"HealBytes-Consult-{appointment_id}-{token}"
    return f"{base_url}/{room_name}"
