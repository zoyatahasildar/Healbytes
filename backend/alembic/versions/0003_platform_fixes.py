"""Add idempotent message keys, Razorpay QR fields, and test doctor directory flag.

Revision ID: 0003_platform_fixes
Revises: 0002_complete_platform_schema
Create Date: 2026-12-02 09:15:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_platform_fixes"
down_revision: Union[str, None] = "0002_complete_platform_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    # 1. Idempotent client_message_id on messages
    op.add_column(
        "messages",
        sa.Column("client_message_id", sa.String(length=80), nullable=True),
    )
    op.create_unique_constraint(
        "uq_messages_sender_client_id",
        "messages",
        ["sender_id", "client_message_id"],
    )

    # 2. Razorpay QR code persistence fields on payments
    op.add_column(
        "payments",
        sa.Column("gateway_qr_id", sa.String(length=120), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("gateway_qr_url", sa.String(length=500), nullable=True),
    )
    op.create_index(
        "ix_payments_gateway_qr_id",
        "payments",
        ["gateway_qr_id"],
        unique=False,
    )

    # 3. Public directory test-account exclusion flag on doctor_profiles
    op.add_column(
        "doctor_profiles",
        sa.Column(
            "is_test_account",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )

    if bind.dialect.name == "postgresql":
        op.execute(
            """
            UPDATE doctor_profiles
            SET is_test_account = TRUE
            WHERE user_id IN (
                SELECT id
                FROM users
                WHERE role = 'DOCTOR'
                  AND (
                    email LIKE 'e2e\\_doc\\_%@example.com' ESCAPE '\\'
                    OR email LIKE 'live.doc.%@example.com'
                    OR full_name LIKE 'Dr. E2E%'
                    OR full_name LIKE 'Dr. Live %'
                  )
            )
            """
        )


def downgrade() -> None:
    op.drop_column("doctor_profiles", "is_test_account")

    op.drop_index("ix_payments_gateway_qr_id", table_name="payments")
    op.drop_column("payments", "gateway_qr_url")
    op.drop_column("payments", "gateway_qr_id")

    op.drop_constraint("uq_messages_sender_client_id", "messages", type_="unique")
    op.drop_column("messages", "client_message_id")
