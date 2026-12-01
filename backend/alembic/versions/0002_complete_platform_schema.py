"""Complete platform schema extensions for availability, consultations, prescriptions, records, password reset, and audit logs.

Revision ID: 0002_complete_platform_schema
Revises: 0001_initial_schema
Create Date: 2026-12-01 21:10:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_complete_platform_schema"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    if bind.dialect.name == "postgresql":
        with op.get_context().autocommit_block():
            op.execute(
                "ALTER TYPE appointment_status_enum ADD VALUE IF NOT EXISTS 'IN_PROGRESS'"
            )

    # Doctor online/offline presence flag
    op.add_column(
        "doctor_profiles",
        sa.Column(
            "is_online",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true(),
        ),
    )

    # Appointments consultation lifecycle & clinical notes
    op.add_column(
        "appointments",
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "appointments",
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "appointments",
        sa.Column("consultation_notes", sa.Text(), nullable=True),
    )
    op.add_column(
        "appointments",
        sa.Column("clinical_assessment", sa.Text(), nullable=True),
    )

    # Prescriptions draft/issued/cancelled/amendment lifecycle
    op.add_column(
        "prescriptions",
        sa.Column("prescription_code", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column(
            "status",
            sa.String(length=20),
            nullable=False,
            server_default="ISSUED",
        ),
    )
    op.add_column(
        "prescriptions",
        sa.Column("clinical_notes", sa.Text(), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column(
            "investigation_refs",
            sa.JSON(),
            nullable=False,
            server_default="[]",
        ),
    )
    op.add_column(
        "prescriptions",
        sa.Column("general_instructions", sa.Text(), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column("cancellation_reason", sa.Text(), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column("supersedes_prescription_id", sa.Integer(), nullable=True),
    )
    op.add_column(
        "prescriptions",
        sa.Column(
            "audit_log",
            sa.JSON(),
            nullable=False,
            server_default="[]",
        ),
    )
    op.create_index(
        "ix_prescriptions_prescription_code",
        "prescriptions",
        ["prescription_code"],
        unique=True,
    )
    op.create_index(
        "ix_prescriptions_status",
        "prescriptions",
        ["status"],
        unique=False,
    )
    op.create_foreign_key(
        "fk_prescriptions_supersedes",
        "prescriptions",
        "prescriptions",
        ["supersedes_prescription_id"],
        ["id"],
        ondelete="SET NULL",
    )

    if bind.dialect.name == "postgresql":
        op.execute(
            """
            UPDATE prescriptions
            SET prescription_code = 'RX-' || LPAD(id::text, 6, '0'),
                issued_at = COALESCE(issued_at, created_at)
            WHERE prescription_code IS NULL
            """
        )

    # Medical records metadata
    op.add_column(
        "medical_records",
        sa.Column(
            "category",
            sa.String(length=60),
            nullable=False,
            server_default="other",
        ),
    )
    op.add_column(
        "medical_records",
        sa.Column("source_facility", sa.String(length=255), nullable=True),
    )

    # Doctor availability config (weekly schedule, overrides, breaks, leave)
    op.create_table(
        "doctor_availability_configs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("doctor_id", sa.Integer(), nullable=False),
        sa.Column(
            "timezone",
            sa.String(length=80),
            nullable=False,
            server_default="UTC",
        ),
        sa.Column(
            "slot_duration_minutes",
            sa.Integer(),
            nullable=False,
            server_default="30",
        ),
        sa.Column("weekly_schedule", sa.JSON(), nullable=False),
        sa.Column("date_overrides", sa.JSON(), nullable=False),
        sa.Column("unavailable_dates", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["doctor_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("doctor_id"),
    )
    op.create_index(
        "ix_doctor_availability_configs_id",
        "doctor_availability_configs",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_doctor_availability_configs_doctor_id",
        "doctor_availability_configs",
        ["doctor_id"],
        unique=True,
    )

    # Password reset tokens
    op.create_table(
        "password_reset_tokens",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_password_reset_tokens_id",
        "password_reset_tokens",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_password_reset_tokens_user_id",
        "password_reset_tokens",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_password_reset_tokens_token_hash",
        "password_reset_tokens",
        ["token_hash"],
        unique=True,
    )

    # Audit logs
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("entity_type", sa.String(length=60), nullable=False),
        sa.Column("entity_id", sa.Integer(), nullable=True),
        sa.Column("details", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_audit_logs_id", "audit_logs", ["id"], unique=False)
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"], unique=False)
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"], unique=False)
    op.create_index(
        "ix_audit_logs_entity_type", "audit_logs", ["entity_type"], unique=False
    )
    op.create_index("ix_audit_logs_entity_id", "audit_logs", ["entity_id"], unique=False)
    op.create_index(
        "ix_audit_logs_created_at", "audit_logs", ["created_at"], unique=False
    )


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("password_reset_tokens")
    op.drop_table("doctor_availability_configs")

    op.drop_column("medical_records", "source_facility")
    op.drop_column("medical_records", "category")

    op.drop_constraint("fk_prescriptions_supersedes", "prescriptions", type_="foreignkey")
    op.drop_index("ix_prescriptions_status", table_name="prescriptions")
    op.drop_index("ix_prescriptions_prescription_code", table_name="prescriptions")
    op.drop_column("prescriptions", "audit_log")
    op.drop_column("prescriptions", "supersedes_prescription_id")
    op.drop_column("prescriptions", "cancellation_reason")
    op.drop_column("prescriptions", "cancelled_at")
    op.drop_column("prescriptions", "expires_at")
    op.drop_column("prescriptions", "issued_at")
    op.drop_column("prescriptions", "general_instructions")
    op.drop_column("prescriptions", "investigation_refs")
    op.drop_column("prescriptions", "clinical_notes")
    op.drop_column("prescriptions", "status")
    op.drop_column("prescriptions", "prescription_code")

    op.drop_column("appointments", "clinical_assessment")
    op.drop_column("appointments", "consultation_notes")
    op.drop_column("appointments", "completed_at")
    op.drop_column("appointments", "started_at")

    op.drop_column("doctor_profiles", "is_online")
