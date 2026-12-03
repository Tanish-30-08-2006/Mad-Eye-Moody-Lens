"""Multi-Stakeholder OAuth 2.0 / JWT Authentication & Role-Based Access Control (RBAC).

Provides:
- Role hierarchy: PUBLIC (anonymous), JOURNALIST, ENTERPRISE_ADMIN, GOVT_OFFICER.
- Subscription tiers: COMMUNITY, JOURNALIST_PRO, ENTERPRISE_SUITE, SOVEREIGN_GOVTECH.
- Zero-login anonymous fallback for everyday public users.
- Cryptographically signed JWT tokens with claims (role, org, tier, permissions, jti).
- Token revocation and Redis blacklist with TTL for secure logout.
- Unique cryptographically random salts per user for PBKDF2 password hashing.
- FastAPI dependency injection (get_optional_user, get_current_user, require_role).
- Persistent user lookup backed by PostgreSQL / SQLite.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import threading
import uuid
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.logging import get_logger
from app.core.redis import get_redis

UTC = timezone.utc
log = get_logger(__name__)

# -----------------------------------------------------------------------------
# Roles, Tiers & Permissions
# -----------------------------------------------------------------------------

class UserRole(str, Enum):
    PUBLIC = "public"
    JOURNALIST = "journalist"
    ENTERPRISE_ADMIN = "enterprise_admin"
    GOVT_OFFICER = "govt_officer"


class SubscriptionTier(str, Enum):
    COMMUNITY = "community"                  # Free / Public good
    JOURNALIST_PRO = "journalist_pro"        # Media License (heatmaps + dossier)
    ENTERPRISE_SUITE = "enterprise_suite"    # B2B SaaS (Meta, Reddit: telemetry + warning)
    SOVEREIGN_GOVTECH = "sovereign_govtech"  # Institutional (law enforcement + case tracking)


ROLE_TIER_MAPPING: dict[UserRole, SubscriptionTier] = {
    UserRole.PUBLIC: SubscriptionTier.COMMUNITY,
    UserRole.JOURNALIST: SubscriptionTier.JOURNALIST_PRO,
    UserRole.ENTERPRISE_ADMIN: SubscriptionTier.ENTERPRISE_SUITE,
    UserRole.GOVT_OFFICER: SubscriptionTier.SOVEREIGN_GOVTECH,
}

# Granular permissions assigned per role
ROLE_PERMISSIONS: dict[UserRole, set[str]] = {
    UserRole.PUBLIC: {
        "analyze:basic",
        "compare:duplicate",
        "read:verdict",
    },
    UserRole.JOURNALIST: {
        "analyze:basic",
        "compare:duplicate",
        "read:verdict",
        "analyze:heatmap",
        "export:pdf_dossier",
        "read:provenance",
    },
    UserRole.ENTERPRISE_ADMIN: {
        "analyze:basic",
        "compare:duplicate",
        "read:verdict",
        "analyze:heatmap",
        "export:pdf_dossier",
        "read:provenance",
        "telemetry:extract",
        "action:issue_warning",
        "action:escalate_govt",
        "enterprise:batch_scan",
    },
    UserRole.GOVT_OFFICER: {
        "analyze:basic",
        "compare:duplicate",
        "read:verdict",
        "analyze:heatmap",
        "export:pdf_dossier",
        "read:provenance",
        "telemetry:extract",
        "gov:view_threats",
        "gov:manage_cases",
        "gov:issue_takedown",
        "gov:export_court_evidence",
    },
}


# -----------------------------------------------------------------------------
# Security Settings & Token Constants
# -----------------------------------------------------------------------------

JWT_ALGORITHM = "HS256"
JWT_ISSUER = "mad-eye-moody-lens"
JWT_AUDIENCE = "mml-api"
ACCESS_TOKEN_EXPIRE_MINUTES = 15
REFRESH_TOKEN_EXPIRE_DAYS = 7

# Known default/compromised keys that must never be accepted in production
KNOWN_COMPROMISED_SECRETS = {
    "mad-eye-moody-lens-rbac-secret-key-35-it314",
    "secret",
    "changeme",
    "change-me-in-production",
    "testsecret",
    "defaultsecret",
}

# Ephemeral secret for non-production environments when none is provided
_DEV_FALLBACK_SECRET = secrets.token_hex(32)

# In-memory revocation fallback for testing or Redis-less local dev
_IN_MEMORY_REVOKED_JTIS: set[str] = set()
_REVOCATION_LOCK = threading.Lock()


def get_jwt_secret() -> str:
    """Returns the active JWT signing secret after validating environment constraints."""
    configured = getattr(settings, "jwt_secret", None) or os.getenv("MML_JWT_SECRET")
    is_prod = settings.is_production or os.getenv("MML_ENV") == "production"

    if is_prod:
        if not configured:
            raise RuntimeError(
                "CRITICAL SECURITY CONFIGURATION ERROR: MML_JWT_SECRET environment variable is missing in production. "
                "Application startup aborted. Generate a 256-bit secret using 'openssl rand -hex 32'."
            )
        if configured in KNOWN_COMPROMISED_SECRETS:
            raise RuntimeError(
                "CRITICAL SECURITY CONFIGURATION ERROR: MML_JWT_SECRET matches a known compromised default key. "
                "Application startup aborted. Rotate MML_JWT_SECRET immediately."
            )
        if len(configured) < 32:
            raise RuntimeError(
                "CRITICAL SECURITY CONFIGURATION ERROR: MML_JWT_SECRET is too short (< 32 characters) for production. "
                "Application startup aborted."
            )
        return configured

    if configured:
        return configured

    return _DEV_FALLBACK_SECRET


def validate_jwt_secret_on_startup() -> None:
    """Validates signing key during application initialization."""
    get_jwt_secret()


# -----------------------------------------------------------------------------
# Password Hashing & Verification (Unique Cryptographic Salt Per User)
# -----------------------------------------------------------------------------

def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    """PBKDF2-HMAC-SHA256 password hashing with unique per-user cryptographically random salt.

    Returns:
        tuple[str, str]: (hash_hex, salt_hex)
    """
    if salt is None:
        salt = secrets.token_hex(16)
    hashed = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return hashed, salt


def verify_password(plain_password: str, hashed_password: str, salt: str | None = None) -> bool:
    """Verifies a plain password against stored hash using unique salt or legacy static salt."""
    if salt:
        check_hash = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
        return hmac.compare_digest(check_hash, hashed_password)

    # Backward compatibility with legacy static salt
    legacy_hash = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), b"mml_rbac_salt_2026", 100_000).hex()
    return hmac.compare_digest(legacy_hash, hashed_password)


# -----------------------------------------------------------------------------
# User Context & Persistent Lookup
# -----------------------------------------------------------------------------

class UserContext(BaseModel):
    user_id: str | None = None
    email: str
    role: UserRole
    role_status: str = "active"
    requested_role: UserRole | None = None
    org_name: str | None = None
    subscription_tier: SubscriptionTier
    permissions: list[str] = Field(default_factory=list)
    is_anonymous: bool = False

    def has_permission(self, perm: str) -> bool:
        return perm in self.permissions


class UserRecord(BaseModel):
    user_id: str
    email: str
    password_hash: str
    password_salt: str = ""
    role: UserRole
    role_status: str = "active"
    requested_role: UserRole | None = None
    org_name: str | None = None
    subscription_tier: SubscriptionTier = SubscriptionTier.COMMUNITY
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    is_active: bool = True
    token_version: int = 1


def effective_user_role(user: UserRecord) -> UserRole:
    """Returns effective authorized role (pending/unapproved privileged roles stay PUBLIC)."""
    if not user.is_active:
        return UserRole.PUBLIC
    if user.role != UserRole.PUBLIC and user.role_status != "active":
        return UserRole.PUBLIC
    return user.role


# Pre-seeded test accounts initialized ONLY for development and automated testing
PRESEEDED_USERS: dict[str, UserRecord] = {}
USER_REGISTRY: dict[str, UserRecord] = {}


def _init_dev_preseeded_users() -> None:
    """Initializes in-memory demo users with per-user dynamic salts in non-production environments."""
    if settings.is_production:
        return

    demos = [
        ("public@moodylens.local", "Public123!", "usr-public-00000000-0001", UserRole.PUBLIC, "Community Member", SubscriptionTier.COMMUNITY),
        ("journalist@reuters-factcheck.org", "Journalist123!", "usr-journo-00000000-0002", UserRole.JOURNALIST, "Reuters Fact-Check Bureau", SubscriptionTier.JOURNALIST_PRO),
        ("moderator@meta-safety.internal", "Enterprise123!", "usr-ent-00000000-0003", UserRole.ENTERPRISE_ADMIN, "Meta Trust & Safety Operations", SubscriptionTier.ENTERPRISE_SUITE),
        ("officer@cert-in.gov.in", "GovtOfficer123!", "usr-govt-00000000-0004", UserRole.GOVT_OFFICER, "CERT-In / National Cyber Crime Cell", SubscriptionTier.SOVEREIGN_GOVTECH),
    ]
    for email, pwd, uid, role, org, tier in demos:
        h, s = hash_password(pwd)
        record = UserRecord(
            user_id=uid,
            email=email,
            password_hash=h,
            password_salt=s,
            role=role,
            org_name=org,
            subscription_tier=tier,
        )
        PRESEEDED_USERS[email] = record
        USER_REGISTRY[email] = record


_init_dev_preseeded_users()


def _record_from_db_user(db_user: Any) -> UserRecord:
    try:
        role = UserRole(db_user.role)
    except ValueError:
        role = UserRole.PUBLIC
    role_status = getattr(db_user, "role_status", None) or "active"
    raw_req = getattr(db_user, "requested_role", None)
    requested_role: UserRole | None = None
    if raw_req:
        try:
            requested_role = UserRole(raw_req)
        except ValueError:
            requested_role = None
    if role != UserRole.PUBLIC and role_status != "active":
        role = UserRole.PUBLIC
        tier = SubscriptionTier.COMMUNITY
    else:
        try:
            tier = SubscriptionTier(db_user.subscription_tier)
        except ValueError:
            tier = ROLE_TIER_MAPPING.get(role, SubscriptionTier.COMMUNITY)

    return UserRecord(
        user_id=str(db_user.id),
        email=db_user.email,
        password_hash=db_user.password_hash,
        password_salt=db_user.password_salt,
        role=role,
        role_status=role_status,
        requested_role=requested_role,
        org_name=db_user.org_name,
        subscription_tier=tier,
        created_at=db_user.created_at,
        is_active=db_user.is_active,
        token_version=int(getattr(db_user, "token_version", 1) or 1),
    )


def get_user_record(email: str, *, raise_on_db_error: bool = False) -> UserRecord | None:
    """Retrieves user record from database, failing closed when raise_on_db_error=True."""
    clean = email.strip().lower()
    try:
        from app.services.users import get_user_by_email

        db_user = get_user_by_email(clean)
        if db_user is not None:
            return _record_from_db_user(db_user)
    except Exception as exc:
        log.error("Database user lookup failed: %s", type(exc).__name__)
        if raise_on_db_error or settings.is_production:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication service unavailable: unable to verify account state.",
            ) from exc
        return None

    if not settings.is_production:
        return USER_REGISTRY.get(clean)

    return None


def get_user_record_strict(email: str) -> UserRecord | None:
    """Strict user lookup that fails closed with HTTP 503 if the database cannot be reached."""
    return get_user_record(email, raise_on_db_error=True)


# -----------------------------------------------------------------------------
# JWT Token Generation, Verification & Blacklist Revocation
# -----------------------------------------------------------------------------

def revoke_token(token: str) -> None:
    """Blacklists a JWT until its natural expiration time via Redis.

    Cryptographically validates signature, issuer, audience, and required claims
    ('exp', 'jti'). Already-expired signed tokens (ttl <= 0) return cleanly.
    """
    secret = get_jwt_secret()
    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=[JWT_ALGORITHM],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={"require": ["exp", "jti"], "verify_exp": False},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot revoke invalid token: {exc}",
        ) from exc

    jti = payload.get("jti")
    exp = payload.get("exp")
    if not isinstance(jti, str) or not jti or not isinstance(exp, int | float) or isinstance(exp, bool):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token lacks required 'jti' or 'exp' claims for revocation.",
        )

    now_ts = int(datetime.now(UTC).timestamp())
    ttl = int(exp) - now_ts
    if ttl <= 0:
        return

    with _REVOCATION_LOCK:
        _IN_MEMORY_REVOKED_JTIS.add(jti)
    try:
        r = get_redis()
        r.set(f"jwt:revoked:{jti}", "revoked", ex=ttl)
    except Exception as exc:
        log.error("Redis token revocation failed: %s", exc)
        if settings.is_production:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Security service unavailable: unable to persist token revocation.",
            ) from exc


def consume_refresh_token(jti: str, exp: int) -> None:
    """Atomically consumes a single-use refresh token JTI via Redis SET NX EX.

    Ensures strictly one concurrent /refresh request can claim a given JTI while
    all duplicate/concurrent attempts fail immediately with HTTP 401.
    """
    now_ts = int(datetime.now(UTC).timestamp())
    ttl = int(exp) - now_ts
    if ttl <= 0:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired. Please refresh your session.",
        )

    redis_key = f"jwt:revoked:{jti}"
    try:
        r = get_redis()
        acquired = r.set(redis_key, "revoked", nx=True, ex=ttl)
    except HTTPException:
        raise
    except Exception as exc:
        log.error("Redis atomic refresh consumption failed: %s", exc)
        if settings.is_production:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Security verification unavailable: cannot verify session revocation status.",
            ) from exc
        with _REVOCATION_LOCK:
            if jti in _IN_MEMORY_REVOKED_JTIS:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Refresh token has already been used or revoked. Please sign in again.",
                ) from None
            _IN_MEMORY_REVOKED_JTIS.add(jti)
        return

    if not acquired:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has already been used or revoked. Please sign in again.",
        )
    with _REVOCATION_LOCK:
        _IN_MEMORY_REVOKED_JTIS.add(jti)


def is_token_revoked(jti: str | None) -> bool:
    """Checks whether a token's JTI has been revoked in Redis or in-memory fallback."""
    if not jti:
        return False

    with _REVOCATION_LOCK:
        if jti in _IN_MEMORY_REVOKED_JTIS:
            return True

    try:
        r = get_redis()
        val = r.get(f"jwt:revoked:{jti}")
        return bool(val)
    except Exception as exc:
        log.error("Failed to query Redis token revocation blacklist: %s", exc)
        # Fail closed in production to prevent revoked token reuse
        if settings.is_production:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Security verification unavailable: cannot verify session revocation status.",
            ) from exc
        return False


def create_access_token(
    user: UserRecord,
    expires_delta: timedelta | None = None,
) -> str:
    """Issues a short-lived signed access token bound to current user identity and token_version."""
    now = datetime.now(UTC)
    expire = now + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    role = effective_user_role(user)
    role_perms = sorted(list(ROLE_PERMISSIONS.get(role, set())))
    tier = ROLE_TIER_MAPPING.get(role, SubscriptionTier.COMMUNITY)
    token_jti = str(uuid.uuid4())

    payload = {
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "sub": user.email,
        "user_id": user.user_id,
        "role": role.value,
        "org_name": user.org_name,
        "tier": tier.value,
        "permissions": role_perms,
        "tv": int(getattr(user, "token_version", 1) or 1),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "jti": token_jti,
        "type": "access",
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def create_refresh_token(
    user: UserRecord,
    expires_delta: timedelta | None = None,
) -> str:
    """Issues a cryptographically signed refresh token with unique jti and token_version."""
    now = datetime.now(UTC)
    expire = now + (expires_delta or timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS))
    token_jti = str(uuid.uuid4())

    payload = {
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "sub": user.email,
        "user_id": user.user_id,
        "tv": int(getattr(user, "token_version", 1) or 1),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "jti": token_jti,
        "type": "refresh",
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_token(token: str, expected_type: str = "access") -> dict[str, Any]:
    """Decodes and validates JWT signature, issuer, audience, expiration, required claims, and revocation."""
    try:
        secret = get_jwt_secret()
        payload = jwt.decode(
            token,
            secret,
            algorithms=[JWT_ALGORITHM],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={"require": ["exp", "iat", "iss", "aud", "sub", "jti", "type", "tv"]},
        )

        if payload.get("type") != expected_type:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid token type (expected '{expected_type}')",
            )

        jti = payload.get("jti")
        if is_token_revoked(jti):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has been revoked. Please sign in again.",
            )

        return payload
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired. Please refresh your session.",
        ) from None
    except jwt.InvalidTokenError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authentication token: {e}",
        ) from e


# -----------------------------------------------------------------------------
# FastAPI Dependencies & Anonymous Fallback
# -----------------------------------------------------------------------------

bearer_scheme = HTTPBearer(auto_error=False)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> UserContext:
    """Core RBAC Dependency with Zero-Login Anonymous Fallback and Live DB Re-validation."""
    if credentials is None or not credentials.credentials:
        return UserContext(
            user_id=None,
            email="anonymous@public.net",
            role=UserRole.PUBLIC,
            role_status="active",
            requested_role=None,
            org_name="Public Community",
            subscription_tier=SubscriptionTier.COMMUNITY,
            permissions=sorted(list(ROLE_PERMISSIONS[UserRole.PUBLIC])),
            is_anonymous=True,
        )

    payload = decode_token(credentials.credentials, expected_type="access")
    email = payload.get("sub")
    if not isinstance(email, str) or not email.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token: missing subject.",
        )

    user_record = get_user_record_strict(email)
    if user_record is None or not user_record.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is invalid: account does not exist or has been deactivated.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_tv = payload.get("tv")
    if not isinstance(token_tv, int) or isinstance(token_tv, bool) or token_tv != user_record.token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session invalidated due to account security or role changes. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    role = effective_user_role(user_record)
    tier = ROLE_TIER_MAPPING.get(role, SubscriptionTier.COMMUNITY)
    perms = sorted(list(ROLE_PERMISSIONS.get(role, set())))

    return UserContext(
        user_id=user_record.user_id,
        email=user_record.email,
        role=role,
        role_status=user_record.role_status,
        requested_role=user_record.requested_role,
        org_name=user_record.org_name,
        subscription_tier=tier,
        permissions=perms,
        is_anonymous=False,
    )


def get_current_user(user: UserContext = Depends(get_optional_user)) -> UserContext:
    """Requires an authenticated user (rejects anonymous public callers with 401)."""
    if user.is_anonymous:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in to access this feature.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_role(*allowed_roles: UserRole):
    """Enforces Role-Based Access Control."""
    def role_dependency(user: UserContext = Depends(get_optional_user)) -> UserContext:
        if user.is_anonymous:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required. Please sign in with an authorized account.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if user.role not in allowed_roles:
            role_names = [r.value for r in allowed_roles]
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Access denied: this resource requires one of roles {role_names}. "
                    f"Current account role '{user.role.value}' does not have sufficient privilege."
                ),
            )
        return user

    return role_dependency


def require_permission(permission: str):
    """Enforces specific capability check."""
    def perm_dependency(user: UserContext = Depends(get_optional_user)) -> UserContext:
        if not user.has_permission(permission):
            if user.is_anonymous:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=f"Permission '{permission}' requires user authentication.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: account lacks required permission '{permission}'.",
            )
        return user

    return perm_dependency
