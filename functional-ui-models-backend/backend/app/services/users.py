"""User repository service for database-backed authentication, provisioning, and RBAC."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import RoleProvisioning, User
from app.db.session import session_scope

UTC = timezone.utc


def get_user_by_email(email: str, session: Session | None = None) -> User | None:
    """Retrieves a user by normalized lowercase email address."""
    clean_email = email.strip().lower()
    if session is not None:
        stmt = select(User).where(User.email == clean_email)
        return session.scalar(stmt)

    with session_scope() as s:
        stmt = select(User).where(User.email == clean_email)
        user = s.scalar(stmt)
        if user is not None:
            s.expunge(user)
        return user


def get_user_by_id(user_id: uuid.UUID | str, session: Session | None = None) -> User | None:
    """Retrieves a user by primary key ID."""
    uid = uuid.UUID(str(user_id)) if not isinstance(user_id, uuid.UUID) else user_id
    if session is not None:
        return session.get(User, uid)

    with session_scope() as s:
        user = s.get(User, uid)
        if user is not None:
            s.expunge(user)
        return user


def create_user(
    email: str,
    password_hash: str,
    password_salt: str,
    role: str = "public",
    org_name: str | None = None,
    subscription_tier: str = "community",
    is_active: bool = True,
    role_status: str = "active",
    requested_role: str | None = None,
    approved_by: str | None = None,
    approved_at: datetime | None = None,
    token_version: int = 1,
    session: Session | None = None,
) -> User:
    """Persists a new user record in the database."""
    clean_email = email.strip().lower()
    now = datetime.now(UTC)
    new_user = User(
        id=uuid.uuid4(),
        email=clean_email,
        password_hash=password_hash,
        password_salt=password_salt,
        role=role,
        role_status=role_status,
        requested_role=requested_role,
        approved_by=approved_by,
        approved_at=approved_at,
        token_version=token_version,
        org_name=org_name,
        subscription_tier=subscription_tier,
        is_active=is_active,
        created_at=now,
        updated_at=now,
    )
    if session is not None:
        session.add(new_user)
        session.flush()
        return new_user

    with session_scope() as s:
        s.add(new_user)
        s.flush()
        s.expunge(new_user)
        return new_user


def update_user_role(
    email: str,
    role: str,
    org_name: str | None = None,
    subscription_tier: str | None = None,
    *,
    role_status: str | None = None,
    requested_role: str | None = None,
    clear_requested_role: bool = False,
    approved_by: str | None = None,
    bump_token_version: bool = True,
    session: Session | None = None,
) -> User | None:
    """Administrative role/approval update that increments token_version on security changes."""
    clean_email = email.strip().lower()

    def _apply(user: User) -> None:
        now = datetime.now(UTC)
        user.role = role
        if org_name is not None:
            user.org_name = org_name
        if subscription_tier is not None:
            user.subscription_tier = subscription_tier
        if role_status is not None:
            user.role_status = role_status
        if clear_requested_role:
            user.requested_role = None
        elif requested_role is not None:
            user.requested_role = requested_role
        if approved_by is not None:
            user.approved_by = approved_by
            user.approved_at = now
        if bump_token_version:
            user.token_version = int(user.token_version or 1) + 1
        user.updated_at = now

    if session is not None:
        stmt = select(User).where(User.email == clean_email)
        user = session.scalar(stmt)
        if user is not None:
            _apply(user)
        return user

    with session_scope() as s:
        stmt = select(User).where(User.email == clean_email)
        user = s.scalar(stmt)
        if user is not None:
            _apply(user)
            s.flush()
            s.expunge(user)
        return user


def set_user_requested_role(
    email: str,
    requested_role: str,
    role_status: str = "pending_approval",
    session: Session | None = None,
) -> User | None:
    """Records a pending role request without modifying effective role or permissions."""
    clean_email = email.strip().lower()

    def _apply(user: User) -> None:
        user.requested_role = requested_role
        user.role_status = role_status
        user.updated_at = datetime.now(UTC)

    if session is not None:
        user = session.scalar(select(User).where(User.email == clean_email))
        if user is not None:
            _apply(user)
        return user

    with session_scope() as s:
        user = s.scalar(select(User).where(User.email == clean_email))
        if user is not None:
            _apply(user)
            s.flush()
            s.expunge(user)
        return user


def set_user_active_status(
    email: str,
    is_active: bool,
    session: Session | None = None,
) -> User | None:
    """Activates or deactivates a user account and rotates token_version."""
    clean_email = email.strip().lower()

    def _apply(user: User) -> None:
        user.is_active = is_active
        user.token_version = int(user.token_version or 1) + 1
        user.updated_at = datetime.now(UTC)

    if session is not None:
        user = session.scalar(select(User).where(User.email == clean_email))
        if user is not None:
            _apply(user)
        return user

    with session_scope() as s:
        user = s.scalar(select(User).where(User.email == clean_email))
        if user is not None:
            _apply(user)
            s.flush()
            s.expunge(user)
        return user


def delete_user_by_email(email: str, session: Session | None = None) -> bool:
    """Deletes a user record by normalized email (used by tests and admin cleanup)."""
    clean_email = email.strip().lower()
    if session is not None:
        user = session.scalar(select(User).where(User.email == clean_email))
        if user is None:
            return False
        session.delete(user)
        session.flush()
        return True

    with session_scope() as s:
        user = s.scalar(select(User).where(User.email == clean_email))
        if user is None:
            return False
        s.delete(user)
        s.flush()
        return True


def update_user_password(
    email: str,
    password_hash: str,
    password_salt: str,
    session: Session | None = None,
) -> User | None:
    """Updates password hash and salt for a user and rotates token_version."""
    clean_email = email.strip().lower()

    def _apply(user: User) -> None:
        user.password_hash = password_hash
        user.password_salt = password_salt
        user.token_version = int(user.token_version or 1) + 1
        user.updated_at = datetime.now(UTC)

    if session is not None:
        stmt = select(User).where(User.email == clean_email)
        user = session.scalar(stmt)
        if user is not None:
            _apply(user)
        return user

    with session_scope() as s:
        stmt = select(User).where(User.email == clean_email)
        user = s.scalar(stmt)
        if user is not None:
            _apply(user)
            s.flush()
            s.expunge(user)
        return user


def get_role_provisioning(email: str, session: Session | None = None) -> RoleProvisioning | None:
    """Fetches an active server-side role provisioning record by normalized email."""
    clean_email = email.strip().lower()
    if session is not None:
        return session.scalar(
            select(RoleProvisioning).where(
                RoleProvisioning.email == clean_email,
                RoleProvisioning.is_active.is_(True),
            )
        )

    with session_scope() as s:
        prov = s.scalar(
            select(RoleProvisioning).where(
                RoleProvisioning.email == clean_email,
                RoleProvisioning.is_active.is_(True),
            )
        )
        if prov is not None:
            s.expunge(prov)
        return prov


def upsert_role_provisioning(
    email: str,
    approved_role: str,
    approved_by: str,
    org_name: str | None = None,
    is_active: bool = True,
    session: Session | None = None,
) -> RoleProvisioning:
    """Creates or updates an explicit server-side role provisioning record."""
    clean_email = email.strip().lower()
    now = datetime.now(UTC)

    def _apply(s: Session) -> RoleProvisioning:
        existing = s.scalar(select(RoleProvisioning).where(RoleProvisioning.email == clean_email))
        if existing is not None:
            existing.approved_role = approved_role
            existing.approved_by = approved_by
            if org_name is not None:
                existing.org_name = org_name
            existing.is_active = is_active
            existing.updated_at = now
            s.flush()
            return existing
        rec = RoleProvisioning(
            id=uuid.uuid4(),
            email=clean_email,
            approved_role=approved_role,
            org_name=org_name,
            approved_by=approved_by,
            is_active=is_active,
            created_at=now,
            updated_at=now,
        )
        s.add(rec)
        s.flush()
        return rec

    if session is not None:
        return _apply(session)

    with session_scope() as s:
        rec = _apply(s)
        s.expunge(rec)
        return rec


def deactivate_role_provisioning(
    email: str,
    *,
    approved_by: str,
    approved_role: str | None = None,
    session: Session | None = None,
) -> bool:
    """Deactivates any active server-side role provisioning record for an email."""
    clean_email = email.strip().lower()
    now = datetime.now(UTC)

    def _apply(s: Session) -> bool:
        stmt = select(RoleProvisioning).where(
            RoleProvisioning.email == clean_email,
            RoleProvisioning.is_active.is_(True),
        )
        if approved_role is not None:
            stmt = stmt.where(RoleProvisioning.approved_role == approved_role)
        rec = s.scalar(stmt)
        if rec is None:
            return False
        rec.is_active = False
        rec.approved_by = approved_by
        rec.updated_at = now
        s.flush()
        return True

    if session is not None:
        return _apply(session)

    with session_scope() as s:
        return _apply(s)
