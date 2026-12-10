"""Create events table.

Revision ID: 0002_events
Revises: 0001_users
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_events"
down_revision = "0001_users"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "events",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("code", sa.String(64), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("venue", sa.String(200), nullable=False),
        sa.Column("category", sa.String(100), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ticket_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("available_seats", sa.Integer(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("ticket_price >= 0", name="events_price_nonnegative"),
        sa.CheckConstraint("available_seats >= 0", name="events_seats_nonnegative"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("ix_events_code", "events", ["code"])
    op.create_index("ix_events_starts_at", "events", ["starts_at"])


def downgrade():
    op.drop_index("ix_events_starts_at", table_name="events")
    op.drop_index("ix_events_code", table_name="events")
    op.drop_table("events")
