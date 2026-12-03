"""E5 known-fake matching: PDQ hashes of media an operator confirmed as manipulated.

Hashes only (256 bits each, irreversible), and only of confirmed fakes: user uploads are
hashed in memory for the comparison and never stored. Removal keeps the row (audit trail)
with ``removed_at`` set; removed entries are never matched.

Revision ID: 0005_known_fakes
Revises: 0004_daily_stats
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0005_known_fakes"
down_revision = "0004_daily_stats"
branch_labels = None
depends_on = None

JSON = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "known_fakes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("media_type", sa.String(8), nullable=False),
        sa.Column("hashes", JSON, nullable=False),
        sa.Column("label", sa.String(120), nullable=False),
        sa.Column("source", sa.String(8), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("media_type IN ('image','video')", name="ck_known_fakes_media_type"),
        sa.CheckConstraint("source IN ('import','upload')", name="ck_known_fakes_source"),
    )
    op.create_index("ix_known_fakes_created_at", "known_fakes", ["created_at"])


def downgrade() -> None:
    op.drop_table("known_fakes")
