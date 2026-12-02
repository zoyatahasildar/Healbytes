import asyncio
from contextlib import asynccontextmanager
import logging

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.database.session import get_db
from app.services.notification_service import set_main_event_loop
from app.routers import (
    appointments,
    auth,
    availability,
    doctors,
    files,
    medical_records,
    messages,
    notifications,
    patients,
    payments,
    prescriptions,
)

logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    set_main_event_loop(asyncio.get_running_loop())
    try:
        yield
    finally:
        set_main_event_loop(None)


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        description=(
            "HealBytes Healthcare Coordination Backend API for Patients and Doctors."
        ),
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    @app.get("/health", tags=["Health"])
    def health_check(db: Session = Depends(get_db)):
        try:
            db.execute(text("SELECT 1"))
            db_ok = True
        except Exception:
            db_ok = False
        return {
            "status": "healthy" if db_ok else "degraded",
            "app": settings.APP_NAME,
            "environment": settings.APP_ENV,
            "database": "connected" if db_ok else "disconnected",
        }

    prefix = settings.API_V1_PREFIX
    app.include_router(auth.router, prefix=prefix)
    app.include_router(doctors.router, prefix=prefix)
    app.include_router(patients.router, prefix=prefix)
    app.include_router(availability.router, prefix=prefix)
    app.include_router(appointments.router, prefix=prefix)
    app.include_router(notifications.router, prefix=prefix)
    app.include_router(messages.router, prefix=prefix)
    app.include_router(files.router, prefix=prefix)
    app.include_router(medical_records.router, prefix=prefix)
    app.include_router(prescriptions.router, prefix=prefix)
    app.include_router(payments.router, prefix=prefix)

    return app


app = create_app()
