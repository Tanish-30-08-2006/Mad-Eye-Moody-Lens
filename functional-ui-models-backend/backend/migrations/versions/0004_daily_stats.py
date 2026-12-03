"""E6 daily analytics: one row per (UTC day, media type), counts only.

Rolled up from the C5 day counters in Redis by the hourly maintenance sweep, so the numbers
outlive Redis's 35-day window. No ids, no users, no clients: nothing here identifies anyone.

Revision ID: 0004_daily_stats
Revises: 0003_evidence
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0004_daily_stats"
down_revision = "0003_evidence"
branch_labels = None
depends_on = None

JSON = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "daily_stats",
        sa.Column("day", sa.Date(), primary_key=True),
        sa.Column("media_type", sa.String(8), primary_key=True),
        sa.Column("analyses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("likely_real", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("uncertain", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("likely_fake", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("latency", JSON, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("daily_stats")
