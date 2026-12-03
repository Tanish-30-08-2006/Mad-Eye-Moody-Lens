"""Add RBAC approval metadata, token versioning, and server-side role provisioning table.

Revision ID: 0006_user_auth_security
Revises: 0005_known_fakes
"""

import sqlalchemy as sa
from alembic import op

revision = "0006_user_auth_security"
down_revision = "0005_known_fakes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("role_status", sa.String(32), nullable=False, server_default="active"))
        batch_op.add_column(sa.Column("requested_role", sa.String(32), nullable=True))
        batch_op.add_column(sa.Column("approved_by", sa.String(255), nullable=True))
        batch_op.add_column(sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("token_version", sa.Integer(), nullable=False, server_default="1"))

    op.create_table(
        "role_provisionings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("approved_role", sa.String(32), nullable=False),
        sa.Column("org_name", sa.String(255), nullable=True),
        sa.Column("approved_by", sa.String(255), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_role_provisionings_email", "role_provisionings", ["email"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_role_provisionings_email", table_name="role_provisionings")
    op.drop_table("role_provisionings")
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("token_version")
        batch_op.drop_column("approved_at")
        batch_op.drop_column("approved_by")
        batch_op.drop_column("requested_role")
        batch_op.drop_column("role_status")
