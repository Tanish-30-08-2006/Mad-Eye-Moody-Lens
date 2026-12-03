"""PostgreSQL schema (design doc Section 7).

Only results, job state and sign-in accounts are stored: never media, file names, EXIF or IPs.
JSON columns use JSONB on PostgreSQL and plain JSON elsewhere (SQLite in tests).
Schema changes go through Alembic (``migrations/``).
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Optional

from sqlalchemy import JSON, Boolean, CheckConstraint, Date, DateTime, Float, Integer, String, Text, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

JsonType = JSON().with_variant(JSONB(), "postgresql")


class Base(DeclarativeBase):
    pass


class Analysis(Base):
    __tablename__ = "analyses"
    __table_args__ = (
        CheckConstraint("media_type IN ('image','audio','video')", name="ck_analyses_media_type"),
        CheckConstraint("verdict IN ('likely_real','uncertain','likely_fake')", name="ck_analyses_verdict"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    media_type: Mapped[str] = mapped_column(String(8))
    verdict: Mapped[str] = mapped_column(String(16))
    fake_probability: Mapped[float] = mapped_column(Float)
    scores: Mapped[list] = mapped_column(JsonType)
    segments: Mapped[list] = mapped_column(JsonType, default=list)
    details: Mapped[dict] = mapped_column(JsonType, default=dict)
    model_versions: Mapped[dict] = mapped_column(JsonType, default=dict)
    explanation_count: Mapped[int] = mapped_column(Integer, default=0)
    # migration 0002: derived findings only, never pixels, prompts or raw EXIF.
    evidence: Mapped[list] = mapped_column(JsonType, default=list)
    summary: Mapped[list] = mapped_column(JsonType, default=list)
    forensics_count: Mapped[int] = mapped_column(Integer, default=0)  # layers under forensics/<id>/
    processing_ms: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (CheckConstraint("status IN ('queued','running','done','failed')", name="ck_jobs_status"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    status: Mapped[str] = mapped_column(String(8), default="queued")
    progress: Mapped[float] = mapped_column(Float, default=0.0)
    stage: Mapped[Optional[str]] = mapped_column(String(12), default="queued")  # noqa: UP007
    # Pre-allocated at enqueue so a retried task writes the same analyses row
    # (idempotent). No foreign key: the analysis row only exists once the job is done.
    analysis_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # noqa: UP007 # user-facing message only
    celery_task_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)  # noqa: UP007
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)  # noqa: UP007
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)  # noqa: UP007
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    password_salt: Mapped[str] = mapped_column(String(64), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="public", nullable=False)
    role_status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)
    requested_role: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)  # noqa: UP007
    approved_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # noqa: UP007
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)  # noqa: UP007
    token_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    org_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # noqa: UP007
    subscription_tier: Mapped[str] = mapped_column(String(32), default="community", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class RoleProvisioning(Base):
    """Explicit server-side role allowlist/approval records for privileged accounts."""

    __tablename__ = "role_provisionings"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    approved_role: Mapped[str] = mapped_column(String(32), nullable=False)
    org_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # noqa: UP007
    approved_by: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class DailyStat(Base):
    """E6: one day's aggregate per media type . Counts only, no per-user rows."""

    __tablename__ = "daily_stats"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    media_type: Mapped[str] = mapped_column(String(8), primary_key=True)
    analyses: Mapped[int] = mapped_column(Integer, default=0)
    likely_real: Mapped[int] = mapped_column(Integer, default=0)
    uncertain: Mapped[int] = mapped_column(Integer, default=0)
    likely_fake: Mapped[int] = mapped_column(Integer, default=0)
    latency: Mapped[list] = mapped_column(JsonType, default=list)  # counts per LATENCY_EDGES_MS bucket
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class KnownFake(Base):
    """E5: perceptual hashes of media an operator confirmed as manipulated.

    Only PDQ hashes (256 bits each, which can't reconstruct the media), and only of confirmed
    fakes. Uploads are hashed in memory to compare and the hash is discarded: never stored here.
    """

    __tablename__ = "known_fakes"
    __table_args__ = (
        CheckConstraint("media_type IN ('image','video')", name="ck_known_fakes_media_type"),
        CheckConstraint("source IN ('import','upload')", name="ck_known_fakes_source"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    media_type: Mapped[str] = mapped_column(String(8))
    hashes: Mapped[list] = mapped_column(JsonType)  # 64-char hex PDQ hashes (1 for images, frames for video)
    label: Mapped[str] = mapped_column(String(120))  # operator's note shown with a match: no personal data
    source: Mapped[str] = mapped_column(String(8))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
