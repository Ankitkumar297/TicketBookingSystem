"""Create bookings table.

Revision ID: 0003_bookings
Revises: 0002_events
"""
from alembic import op
import sqlalchemy as sa

revision = "0003_bookings"
down_revision = "0002_events"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("event_id", sa.Uuid(as_uuid=True), sa.ForeignKey("events.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("total_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("booked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="confirmed"),
        sa.CheckConstraint("quantity > 0", name="bookings_quantity_positive"),
        sa.CheckConstraint("total_price >= 0", name="bookings_total_nonnegative"),
        sa.CheckConstraint("status IN ('confirmed', 'cancelled')", name="bookings_status_valid"),
    )
    op.create_index("ix_bookings_user_id", "bookings", ["user_id"])
    op.create_index("ix_bookings_event_id", "bookings", ["event_id"])


def downgrade():
    op.drop_index("ix_bookings_event_id", table_name="bookings")
    op.drop_index("ix_bookings_user_id", table_name="bookings")
    op.drop_table("bookings")
