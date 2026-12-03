"""evidence: analyses.evidence, analyses.summary, analyses.forensics_count.

Additive only (API 1.2): existing rows get empty lists and 0, so results stored by
older code keep loading. Evidence holds derived findings (flags, categories,
numbers), never pixels, prompts or raw EXIF (CLAUDE.md privacy rules).

Revision ID: 0003_evidence
Revises: 0002_add_users_table
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003_evidence"
down_revision = "0002_add_users_table"
branch_labels = None
depends_on = None

JSON = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    with op.batch_alter_table("analyses") as batch:  # batch: SQLite (dev) can't ALTER ADD with defaults freely
        batch.add_column(sa.Column("evidence", JSON, nullable=False, server_default=sa.text("'[]'")))
        batch.add_column(sa.Column("summary", JSON, nullable=False, server_default=sa.text("'[]'")))
        batch.add_column(sa.Column("forensics_count", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    with op.batch_alter_table("analyses") as batch:
        batch.drop_column("forensics_count")
        batch.drop_column("summary")
        batch.drop_column("evidence")
