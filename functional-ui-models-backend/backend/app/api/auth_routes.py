"""Authentication and Multi-Stakeholder RBAC API routes under ``/api/v1/auth``."""

from __future__ import annotations

# Standard library imports
import os
import re
import secrets
from datetime import datetime, timezone
from typing import Any

import httpx
import jwt
from fastapi import APIRouter, Body, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials

from app.core.auth import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ROLE_PERMISSIONS,
    ROLE_TIER_MAPPING,
    USER_REGISTRY,
    SubscriptionTier,
    UserContext,
    UserRecord,
    UserRole,
    bearer_scheme,
    consume_refresh_token,
    create_access_token,
    create_refresh_token,
    decode_token,
    effective_user_role,
    get_optional_user,
    get_user_record_strict,
    hash_password,
    require_role,
    revoke_token,
    verify_password,
)
from app.core.config import settings
from app.core.logging import get_logger
from app.db.session import session_scope
from app.schemas import (
    PKCE_VERIFIER_PATTERN,
    AdminApproveJournalistRequest,
    AdminRoleAssignRequest,
    AdminUserStatusRequest,
    DemoAccountInfo,
    ErrorBody,
    GoogleOAuthRequest,
    LoginRequest,
    LogoutRequest,
    OAuthCallbackRequest,
    OAuthProviderInfo,
    RefreshTokenRequest,
    RegisterRequest,
    RoleStatusType,
    TokenResponse,
    UserProfile,
    UserRoleType,
)
from app.services.users import (
    create_user,
    deactivate_role_provisioning,
    get_role_provisioning,
    get_user_by_email,
    set_user_active_status,
    set_user_requested_role,
    update_user_role,
    upsert_role_provisioning,
)

UTC = timezone.utc
log = get_logger(__name__)

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
DEFAULT_PRODUCTION_CALLBACK_URI = "https://mad-eye-moody-lens.vercel.app/oauth/callback"

auth_router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

_google_jwks_client: jwt.PyJWKClient | None = None


def get_google_client_id() -> str:
    """Reads GOOGLE_CLIENT_ID from process env or Pydantic Settings (.env) without hardcoded fallback."""
    return (
        os.environ.get("GOOGLE_CLIENT_ID")
        or os.environ.get("MML_GOOGLE_CLIENT_ID")
        or settings.google_client_id
        or ""
    ).strip()


def get_google_client_secret() -> str:
    """Reads GOOGLE_CLIENT_SECRET exclusively on the backend from env or Pydantic Settings (.env)."""
    return (
        os.environ.get("GOOGLE_CLIENT_SECRET")
        or os.environ.get("MML_GOOGLE_CLIENT_SECRET")
        or settings.google_client_secret
        or ""
    ).strip()


def is_google_oauth_configured() -> bool:
    """True when both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are non-empty."""
    return bool(get_google_client_id() and get_google_client_secret())


def require_google_oauth_config() -> tuple[str, str]:
    """Returns configured (client_id, client_secret) or fails closed with HTTP 503."""
    client_id = get_google_client_id()
    client_secret = get_google_client_secret()
    if not client_id or not client_secret:
        log.error(
            "google_oauth_misconfigured",
            has_client_id=bool(client_id),
            has_client_secret=bool(client_secret),
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google sign-in is not configured on the server. Please contact the administrator.",
        )
    return client_id, client_secret


def get_allowed_google_redirect_uris() -> set[str]:
    """Returns exact allowed OAuth redirect URIs configured for this environment."""
    allowed: set[str] = set()
    env_uris = os.environ.get("GOOGLE_ALLOWED_REDIRECT_URIS", "").strip()
    if env_uris:
        for item in env_uris.split(","):
            if item.strip():
                allowed.add(item.strip())
    for item in settings.google_allowed_redirect_uris:
        if item.strip():
            allowed.add(item.strip())

    for origin in settings.cors_origins:
        if origin.strip():
            allowed.add(f"{origin.strip().rstrip('/')}/oauth/callback")

    allowed.add(DEFAULT_PRODUCTION_CALLBACK_URI)
    if not settings.is_production:
        allowed.update(
            {
                "http://localhost:5173/oauth/callback",
                "http://127.0.0.1:5173/oauth/callback",
                "http://localhost:3000/oauth/callback",
            }
        )
    return allowed


def _validate_google_redirect_uri(redirect_uri: str) -> str:
    clean = (redirect_uri or "").strip()
    if not clean or clean not in get_allowed_google_redirect_uris():
        log.warning("google_oauth_invalid_redirect_uri")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google OAuth redirect URI is not authorized for this application.",
        )
    return clean


def get_google_jwks_client() -> jwt.PyJWKClient:
    """Returns singleton JWKS client for verifying Google ID tokens."""
    global _google_jwks_client
    if _google_jwks_client is None:
        _google_jwks_client = jwt.PyJWKClient(
            "https://www.googleapis.com/oauth2/v3/certs",
            cache_keys=True,
        )
    return _google_jwks_client


def verify_google_id_token(
    id_token_str: str,
    expected_client_id: str,
    jwks_client: jwt.PyJWKClient | None = None,
) -> dict[str, Any]:
    """Cryptographically verifies a Google OAuth 2.0 ID token.

    Validates:
    - RS256 signature against Google JWKS public certificates.
    - Token expiration (exp).
    - Expected Audience (aud == expected_client_id).
    - Trusted Issuer (iss in ("accounts.google.com", "https://accounts.google.com")).
    - Verified email (email_verified is True).
    """
    if not id_token_str or not isinstance(id_token_str, str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing or invalid Google ID token.",
        )

    client = jwks_client or get_google_jwks_client()
    try:
        signing_key = client.get_signing_key_from_jwt(id_token_str)
        payload = jwt.decode(
            id_token_str,
            signing_key.key,
            algorithms=["RS256"],
            audience=expected_client_id,
            issuer=["accounts.google.com", "https://accounts.google.com"],
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except jwt.PyJWKClientConnectionError as exc:
        log.error("google_jwks_fetch_failed", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to reach Google Identity certificates (www.googleapis.com). Please try again shortly.",
        ) from exc
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token has expired. Please sign in again.",
        ) from None
    except jwt.InvalidAudienceError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token audience mismatch: token was not issued for this application.",
        ) from None
    except jwt.InvalidIssuerError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token issuer is not trusted.",
        ) from None
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token signature or claim verification failed.",
        ) from exc

    if not payload.get("email") or not isinstance(payload.get("email"), str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google ID token did not include a valid email address.",
        )

    if payload.get("email_verified") is not True:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google account email address is not verified by Google.",
        )

    return payload


def _build_token_response(user_record: UserRecord) -> TokenResponse:
    access_token = create_access_token(user_record)
    refresh_token = create_refresh_token(user_record)
    role = effective_user_role(user_record)
    tier = ROLE_TIER_MAPPING.get(role, SubscriptionTier.COMMUNITY)
    perms = sorted(list(ROLE_PERMISSIONS.get(role, set())))
    raw_status = user_record.role_status if user_record.role_status in ("active", "pending_approval", "rejected") else "active"
    role_status: RoleStatusType = raw_status  # type: ignore[assignment]
    req_role: UserRoleType | None = (
        user_record.requested_role.value if user_record.requested_role else None  # type: ignore[assignment]
    )

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserProfile(
            user_id=user_record.user_id,
            email=user_record.email,
            role=role.value,  # type: ignore[arg-type]
            role_status=role_status,
            requested_role=req_role,
            org_name=user_record.org_name,
            subscription_tier=tier.value,  # type: ignore[arg-type]
            permissions=perms,
            is_anonymous=False,
        ),
    )


@auth_router.post(
    "/login",
    response_model=TokenResponse,
    responses={401: {"model": ErrorBody}},
    summary="Sign in with stakeholder credentials",
)
def login(creds: LoginRequest) -> TokenResponse:
    """Authenticates a user and returns signed JWT access and refresh tokens."""
    email_clean = creds.email.strip().lower()
    user_record = get_user_record_strict(email_clean)

    if not user_record or not verify_password(
        creds.password,
        user_record.password_hash,
        getattr(user_record, "password_salt", None),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user_record.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Please contact support.",
        )

    return _build_token_response(user_record)


@auth_router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    responses={400: {"model": ErrorBody}, 403: {"model": ErrorBody}},
    summary="Register a new stakeholder account",
)
def register(req: RegisterRequest) -> TokenResponse:
    """Creates a new public account (or public account with pending journalist request).

    Security Enforcement:
    - Client-supplied roles for privileged tiers (GOVT_OFFICER, ENTERPRISE_ADMIN) are rejected with 403.
    - Self-service 'journalist' requests remain at effective role 'public' with role_status='pending_approval'
      until explicitly approved through an authorized administrative workflow.
    """
    email_clean = req.email.strip().lower()

    raw_role = (req.role or "public").strip().lower()
    if raw_role in ("govt_officer", "government", "enterprise_admin", "enterprise", "admin", "administrator"):
        log.warning("register_privileged_role_rejected", email=email_clean)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Privileged roles cannot be self-registered and require an authorized provisioning workflow.",
        )

    requested_role: str | None = "journalist" if raw_role == "journalist" else None
    role_status = "pending_approval" if requested_role == "journalist" else "active"
    role = UserRole.PUBLIC
    tier = SubscriptionTier.COMMUNITY

    existing = get_user_record_strict(email_clean)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"An account with email '{email_clean}' already exists.",
        )

    password_hash, password_salt = hash_password(req.password)
    org_name = req.org_name or ("Independent (Pending Verification)" if requested_role == "journalist" else None)

    try:
        db_user = create_user(
            email=email_clean,
            password_hash=password_hash,
            password_salt=password_salt,
            role=role.value,
            org_name=org_name,
            subscription_tier=tier.value,
            is_active=True,
            role_status=role_status,
            requested_role=requested_role,
        )
        user_record = UserRecord(
            user_id=str(db_user.id),
            email=email_clean,
            password_hash=password_hash,
            password_salt=password_salt,
            role=role,
            role_status=role_status,
            requested_role=UserRole.JOURNALIST if requested_role == "journalist" else None,
            org_name=org_name,
            subscription_tier=tier,
            created_at=db_user.created_at,
            is_active=True,
            token_version=db_user.token_version,
        )
    except Exception as exc:
        log.error("Database user creation failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Registration failed: account storage unavailable.",
        ) from exc

    return _build_token_response(user_record)


@auth_router.get(
    "/me",
    response_model=UserProfile,
    summary="Get current user context (supports anonymous fallback)",
)
def get_me(user: UserContext = Depends(get_optional_user)) -> UserProfile:
    """Returns profile and active capabilities of the caller."""
    raw_status = user.role_status if user.role_status in ("active", "pending_approval", "rejected") else "active"
    role_status: RoleStatusType = raw_status  # type: ignore[assignment]
    req_role: UserRoleType | None = (
        user.requested_role.value if user.requested_role else None  # type: ignore[assignment]
    )
    return UserProfile(
        user_id=user.user_id,
        email=user.email,
        role=user.role.value,  # type: ignore[arg-type]
        role_status=role_status,
        requested_role=req_role,
        org_name=user.org_name,
        subscription_tier=user.subscription_tier.value,  # type: ignore[arg-type]
        permissions=user.permissions,
        is_anonymous=user.is_anonymous,
    )


@auth_router.post(
    "/refresh",
    response_model=TokenResponse,
    responses={401: {"model": ErrorBody}},
    summary="Refresh an expired access token using refresh token",
)
def refresh_token_endpoint(req: RefreshTokenRequest) -> TokenResponse:
    """Rotates tokens given a valid refresh token, re-validating live DB role and token_version."""
    payload = decode_token(req.refresh_token, expected_type="refresh")
    email = payload.get("sub")
    if not isinstance(email, str) or not email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token payload: missing subject identifier.",
        )

    user_record = get_user_record_strict(email)
    if not user_record or not user_record.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session user no longer exists or is deactivated.",
        )

    token_tv = payload.get("tv")
    if not isinstance(token_tv, int) or isinstance(token_tv, bool) or token_tv != user_record.token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session invalidated due to account security or role changes. Please sign in again.",
        )

    jti = payload.get("jti")
    exp = payload.get("exp")
    if not isinstance(jti, str) or not jti or not isinstance(exp, int):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token payload: missing revocation identifiers.",
        )

    consume_refresh_token(jti, exp)
    return _build_token_response(user_record)


def _revoke_logout_token(token: str, token_kind: str) -> tuple[bool, HTTPException | None]:
    """Revokes a single access or refresh token independently while preserving 5xx fail-closed errors."""
    try:
        revoke_token(token)
        return True, None
    except HTTPException as exc:
        if exc.status_code >= 500:
            return False, exc
        log.warning("logout_invalid_token_ignored", token_kind=token_kind, status_code=exc.status_code)
        return False, None


@auth_router.post(
    "/logout",
    status_code=status.HTTP_200_OK,
    summary="Invalidate active user session",
)
def logout(
    req: LogoutRequest | None = Body(default=None),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict[str, Any]:
    """Logs out user and independently invalidates access/refresh tokens via Redis blacklist."""
    tokens_to_revoke: list[tuple[str, str]] = []
    if credentials and credentials.credentials:
        tokens_to_revoke.append(("access", credentials.credentials))
    if req and req.refresh_token:
        tokens_to_revoke.append(("refresh", req.refresh_token))

    if not tokens_to_revoke:
        return {
            "status": "logged_out",
            "message": "No active session token provided to revoke.",
            "was_anonymous": True,
        }

    revoked_any = False
    server_error: HTTPException | None = None
    for token_kind, tok in tokens_to_revoke:
        revoked, err = _revoke_logout_token(tok, token_kind)
        revoked_any = revoked_any or revoked
        if err is not None and server_error is None:
            server_error = err

    if server_error is not None:
        raise server_error

    return {
        "status": "logged_out",
        "message": (
            "User session token has been revoked successfully."
            if revoked_any
            else "Session logout processed."
        ),
        "was_anonymous": False,
    }


@auth_router.get(
    "/demo-accounts",
    response_model=list[DemoAccountInfo],
    summary="List pre-seeded demo accounts for all stakeholders",
)
def list_demo_accounts() -> list[DemoAccountInfo]:
    """Returns stakeholder persona information for testing and demonstration in non-production.

    Security Enforcement (Requirement 8):
    - In production, this endpoint returns an empty list to avoid leaking testing information.
    - Plaintext passwords are never returned.
    """
    if settings.is_production:
        return []

    return [
        DemoAccountInfo(
            stakeholder_name="General Public User",
            role="public",
            tier="community",
            email="public@moodylens.local",
            password="",
            description="Everyday consumer check. Zero login required on extension and website.",
            unlocked_features=[
                "Rapid Triage Verdict (< 1s)",
                "Likely Real / Uncertain / Fake Score",
                "Chrome Extension Right-Click Check",
                "Basic Image Duplicate Compare",
            ],
        ),
        DemoAccountInfo(
            stakeholder_name="Investigative Journalist / Fact-Checker",
            role="journalist",
            tier="journalist_pro",
            email="journalist@reuters-factcheck.org",
            password="",
            description="Verified newsroom / fact-checker desk. Deep XAI explainability.",
            unlocked_features=[
                "Interactive Grad-CAM Heatmap Analysis",
                "0-100% Opacity Crossfader & Tamper %",
                "Certified Watermarked PDF Dossier Export",
                "C2PA Provenance Digital Signature Inspection",
            ],
        ),
        DemoAccountInfo(
            stakeholder_name="Social Media Enterprise Moderator",
            role="enterprise_admin",
            tier="enterprise_suite",
            email="moderator@meta-safety.internal",
            password="",
            description="Platform Trust & Safety teams (Meta, Reddit, X). In-situ account actions.",
            unlocked_features=[
                "Flagged Feed Moderation Queue",
                "Offending Account Telemetry Capture (@handle, URL, UID)",
                "1-Click User Compliance Warning Dispatcher",
                "1-Click Sovereign Escalation to Cyber Crime Authority",
                "High-Throughput Batch Ingestion API",
            ],
        ),
        DemoAccountInfo(
            stakeholder_name="Government Cyber Crime Authority",
            role="govt_officer",
            tier="sovereign_govtech",
            email="officer@cert-in.gov.in",
            password="",
            description="National Security, CERT-In, Law Enforcement Cyber Cells.",
            unlocked_features=[
                "National Threat & Sovereign Disinformation Feed",
                "Defamation Case Tracking & Investigation Queue",
                "Statutory Section 66D IT Act & BNS 2023 Tagging",
                "Emergency Section 69A Takedown Notice Generator",
                "Immutable SHA-256 Evidentiary Chain of Custody",
            ],
        ),
    ]


@auth_router.get(
    "/oauth/providers",
    response_model=list[OAuthProviderInfo],
    summary="List supported OAuth 2.0 Identity Providers",
)
def list_oauth_providers() -> list[OAuthProviderInfo]:
    """Returns supported OAuth 2.0 providers (never exposing client secrets)."""
    google_client_id = get_google_client_id()
    allow_mock = (not settings.is_production) and getattr(settings, "allow_mock_oauth", False)
    return [
        OAuthProviderInfo(
            provider_id="google",
            name="Google Workspace / Account",
            auth_url="https://accounts.google.com/o/oauth2/v2/auth",
            enabled=is_google_oauth_configured(),
            client_id=google_client_id or None,
        ),
        OAuthProviderInfo(
            provider_id="github",
            name="GitHub Organization SSO",
            auth_url="https://github.com/login/oauth/authorize",
            enabled=allow_mock,
        ),
        OAuthProviderInfo(
            provider_id="govid",
            name="Government Digital Identity (MeriPehchaan / GovID)",
            auth_url="https://govid.gov.in/oauth2/authorize",
            enabled=allow_mock,
        ),
    ]


# Trusted Sovereign Government Domain Suffixes (eligibility check only; never sufficient alone)
GOV_DOMAINS_EXACT_SUFFIXES = (
    ".gov.in",
    ".nic.in",
    ".gov",
    ".mil",
    ".gov.uk",
    ".gov.au",
    ".gov.sg",
    ".gc.ca",
    ".canada.ca",
    ".police.uk",
)


def is_valid_government_email(email: str) -> bool:
    """Eligibility check for whether an email belongs to an allowlisted government domain."""
    clean = email.strip().lower()
    if "@" not in clean:
        return False
    domain = clean.split("@")[-1]

    if settings.govt_allowed_domains:
        allowed_domains = {d.strip().lower().lstrip(".") for d in settings.govt_allowed_domains if d.strip()}
        return domain in allowed_domains or any(domain.endswith(f".{d}") for d in allowed_domains)

    for suffix in GOV_DOMAINS_EXACT_SUFFIXES:
        if domain == suffix.lstrip(".") or domain.endswith(suffix):
            return True

    if re.search(r"\.gov\.[a-z]{2}$", domain):
        return True

    return False


def _map_google_token_error(error_code: str) -> tuple[int, str]:
    code_norm = (error_code or "").strip().lower()
    if code_norm == "invalid_grant":
        return (
            status.HTTP_400_BAD_REQUEST,
            "Google authorization code is invalid, expired, or has already been used. Please sign in again.",
        )
    if code_norm == "redirect_uri_mismatch":
        return (
            status.HTTP_400_BAD_REQUEST,
            "Google OAuth redirect URI mismatch. Verify the Authorized Redirect URI in Google Cloud Console.",
        )
    if code_norm in ("invalid_client", "unauthorized_client"):
        return (
            status.HTTP_502_BAD_GATEWAY,
            "Google OAuth client credentials were rejected. Verify GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET belong to the same client.",
        )
    return (
        status.HTTP_400_BAD_REQUEST,
        "Google OAuth token exchange failed. Please sign in again.",
    )


def _google_http_client() -> httpx.Client:
    return httpx.Client(timeout=httpx.Timeout(10.0, connect=5.0))


def _validate_pkce_verifier(code_verifier: str | None) -> str:
    clean = (code_verifier or "").strip()
    if not clean or not PKCE_VERIFIER_PATTERN.fullmatch(clean):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing or invalid PKCE code_verifier for Google authorization code exchange.",
        )
    return clean


def _exchange_google_code(
    code: str,
    redirect_uri: str,
    role: str = "public",
    jwks_client: jwt.PyJWKClient | None = None,
    code_verifier: str = "",
) -> dict[str, Any]:
    """Exchanges Google authorization code + mandatory PKCE verifier for verified claims."""
    validated_verifier = _validate_pkce_verifier(code_verifier)
    if code.startswith("mock-") or code.startswith("test-"):
        if settings.is_production or not getattr(settings, "allow_mock_oauth", False):
            log.warning("mock_oauth_code_rejected")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mock OAuth authorization codes are strictly rejected in this environment.",
            )

        if "unauthorized" in code:
            return {
                "sub": f"mock-sub-{code[:6]}",
                "email": f"public-user-{code[:6]}@gmail.com",
                "name": "Public User",
                "email_verified": True,
                "hd": None,
            }
        if "govt" in code or role == "govt_officer":
            return {
                "sub": "mock-sub-certin",
                "email": "officer@cert-in.gov.in",
                "name": "CERT-In Cyber Officer",
                "email_verified": True,
                "hd": "cert-in.gov.in",
            }
        elif "enterprise" in code or role == "enterprise_admin":
            return {
                "sub": "mock-sub-enterprise",
                "email": "moderator@meta-safety.internal",
                "name": "Platform Moderator",
                "email_verified": True,
                "hd": "meta-safety.internal",
            }
        elif "journalist" in code or role == "journalist":
            return {
                "sub": f"mock-sub-{code[:8]}",
                "email": f"google-tester-{code[:8]}@newsroom-factcheck.org",
                "name": "Journalist Requester",
                "email_verified": True,
                "hd": "newsroom-factcheck.org",
            }
        return {
            "sub": f"mock-sub-{code[:6]}",
            "email": f"general-user-{code[:6]}@moodylens.local",
            "name": "General User",
            "email_verified": True,
            "hd": None,
        }

    client_id, client_secret = require_google_oauth_config()
    validated_redirect = _validate_google_redirect_uri(redirect_uri)

    token_form: dict[str, str] = {
        "code": code,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": validated_redirect,
        "grant_type": "authorization_code",
        "code_verifier": validated_verifier,
    }

    try:
        # Single bounded request: never retry an authorization_code exchange (codes are single-use).
        with _google_http_client() as client:
            token_resp = client.post(
                GOOGLE_TOKEN_URL,
                data=token_form,
                headers={"Accept": "application/json"},
            )
    except httpx.TimeoutException as exc:
        log.error("google_oauth_exchange_timeout", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Timed out communicating with Google Identity services. Please try again.",
        ) from exc
    except (httpx.ConnectError, httpx.RequestError, OSError) as exc:
        log.error("google_oauth_network_failure", error_type=type(exc).__name__, detail=str(exc))
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Unable to reach Google Identity services (oauth2.googleapis.com). "
                "Please check outbound network/DNS connectivity and retry."
            ),
        ) from exc

    if token_resp.status_code != 200:
        err_data: dict[str, Any] = {}
        try:
            err_data = token_resp.json()
        except Exception:
            pass
        google_error = str(err_data.get("error") or "")
        log.warning(
            "google_oauth_token_exchange_rejected",
            status_code=token_resp.status_code,
            google_error=google_error or "unknown",
        )
        http_code, safe_msg = _map_google_token_error(google_error)
        raise HTTPException(status_code=http_code, detail=safe_msg)

    try:
        token_data = token_resp.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Google Identity services returned an invalid response.",
        ) from exc

    id_token = token_data.get("id_token")
    if not id_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google Identity response did not include an id_token.",
        )

    return verify_google_id_token(
        id_token,
        expected_client_id=client_id,
        jwks_client=jwks_client,
    )


def _normalize_requested_role(raw_role: str | None) -> UserRole:
    clean = (raw_role or "public").strip().lower()
    if clean in ("govt_officer", "government"):
        return UserRole.GOVT_OFFICER
    if clean in ("enterprise_admin", "enterprise", "admin", "administrator"):
        return UserRole.ENTERPRISE_ADMIN
    if clean == "journalist":
        return UserRole.JOURNALIST
    return UserRole.PUBLIC


def _authorize_google_user(
    email_clean: str,
    requested_role: UserRole,
    existing_record: UserRecord | None,
) -> tuple[UserRole, str, UserRole | None, bool]:
    """Determines authoritative role & status from DB provisioning, never trusting frontend role alone.

    Returns (role, role_status, pending_requested_role, is_existing_role_update).
    """
    try:
        prov = get_role_provisioning(email_clean)
    except Exception as exc:
        log.error("role_provisioning_lookup_failed", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authorization verification unavailable. Please try again later.",
        ) from exc

    prov_role: UserRole | None = None
    if prov is not None:
        try:
            prov_role = UserRole(prov.approved_role)
        except ValueError:
            prov_role = None

    has_govt_provisioning = (prov_role == UserRole.GOVT_OFFICER) or (
        existing_record is not None
        and existing_record.is_active
        and existing_record.role == UserRole.GOVT_OFFICER
        and existing_record.role_status == "active"
    )
    has_enterprise_provisioning = (prov_role == UserRole.ENTERPRISE_ADMIN) or (
        existing_record is not None
        and existing_record.is_active
        and existing_record.role == UserRole.ENTERPRISE_ADMIN
        and existing_record.role_status == "active"
    )
    has_journalist_provisioning = (prov_role == UserRole.JOURNALIST) or (
        existing_record is not None
        and existing_record.is_active
        and existing_record.role == UserRole.JOURNALIST
        and existing_record.role_status == "active"
    )

    if requested_role == UserRole.GOVT_OFFICER:
        if not (is_valid_government_email(email_clean) and has_govt_provisioning):
            log.warning("govt_role_denied", email=email_clean)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: this Google account is not authorized for Government Official access.",
            )
        return (UserRole.GOVT_OFFICER, "active", None, True)

    if requested_role == UserRole.ENTERPRISE_ADMIN:
        if not has_enterprise_provisioning:
            log.warning("enterprise_role_denied", email=email_clean)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: this Google account is not authorized for Enterprise Administrator access.",
            )
        return (UserRole.ENTERPRISE_ADMIN, "active", None, True)

    if existing_record is not None:
        persisted = effective_user_role(existing_record)
        # Existing privileged/verified roles are NEVER downgraded or overwritten by a login request.
        if persisted in (UserRole.GOVT_OFFICER, UserRole.ENTERPRISE_ADMIN, UserRole.JOURNALIST):
            return (persisted, "active", None, False)

        # Existing public user requesting journalist gets explicit pending status only (remains public).
        if requested_role == UserRole.JOURNALIST:
            if has_journalist_provisioning:
                return (UserRole.JOURNALIST, "active", None, True)
            return (UserRole.PUBLIC, "pending_approval", UserRole.JOURNALIST, False)

        # If admin pre-provisioned an upgrade while user was public, honor explicit server provisioning.
        if prov_role == UserRole.GOVT_OFFICER and is_valid_government_email(email_clean):
            return (UserRole.GOVT_OFFICER, "active", None, True)
        if prov_role in (UserRole.ENTERPRISE_ADMIN, UserRole.JOURNALIST):
            return (prov_role, "active", None, True)

        return (persisted, existing_record.role_status, existing_record.requested_role, False)

    # First-time login user:
    if requested_role == UserRole.JOURNALIST:
        if has_journalist_provisioning:
            return (UserRole.JOURNALIST, "active", None, False)
        return (UserRole.PUBLIC, "pending_approval", UserRole.JOURNALIST, False)

    # Public login for pre-provisioned user uses their explicit provisioning record cleanly.
    if prov_role == UserRole.GOVT_OFFICER and is_valid_government_email(email_clean):
        return (UserRole.GOVT_OFFICER, "active", None, False)
    if prov_role in (UserRole.ENTERPRISE_ADMIN, UserRole.JOURNALIST):
        return (prov_role, "active", None, False)

    return (UserRole.PUBLIC, "active", None, False)


def _materialize_dev_user_in_db(existing_record: UserRecord) -> None:
    """Persists a non-production pre-seeded dev user into SQLite on first mutation."""
    if get_user_by_email(existing_record.email) is not None:
        return
    tier = ROLE_TIER_MAPPING.get(existing_record.role, SubscriptionTier.COMMUNITY)
    create_user(
        email=existing_record.email,
        password_hash=existing_record.password_hash,
        password_salt=existing_record.password_salt,
        role=existing_record.role.value,
        org_name=existing_record.org_name,
        subscription_tier=tier.value,
        is_active=existing_record.is_active,
        role_status=existing_record.role_status,
        requested_role=existing_record.requested_role.value if existing_record.requested_role else None,
        token_version=existing_record.token_version,
    )


@auth_router.post(
    "/oauth/google",
    response_model=TokenResponse,
    summary="Exchange Google authorization code for stakeholder JWT session",
)
def google_oauth_callback(payload: GoogleOAuthRequest) -> TokenResponse:
    """Exchanges Google OAuth 2.0 authorization code for verified identity and issues session JWTs."""
    requested_role = _normalize_requested_role(payload.role)
    user_info = _exchange_google_code(
        payload.code,
        payload.redirect_uri,
        requested_role.value,
        code_verifier=payload.code_verifier,
    )
    email = user_info.get("email")
    if not email or not isinstance(email, str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account did not return a verified email address.",
        )

    email_clean = email.strip().lower()
    name = user_info.get("name") or email_clean.split("@")[0]
    hd = user_info.get("hd")
    org_name = str(hd) if hd else f"{name} (Google Workspace)"

    existing_record = get_user_record_strict(email_clean)
    if existing_record is not None and not existing_record.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Please contact support.",
        )

    role, role_status, pending_role, apply_provisioned_promotion = _authorize_google_user(
        email_clean=email_clean,
        requested_role=requested_role,
        existing_record=existing_record,
    )
    tier = ROLE_TIER_MAPPING.get(role, SubscriptionTier.COMMUNITY)

    if existing_record is None:
        dummy_hash, dummy_salt = hash_password(secrets.token_hex(32))
        try:
            db_user = create_user(
                email=email_clean,
                password_hash=dummy_hash,
                password_salt=dummy_salt,
                role=role.value,
                org_name=org_name,
                subscription_tier=tier.value,
                is_active=True,
                role_status=role_status,
                requested_role=pending_role.value if pending_role else None,
            )
            user_record = UserRecord(
                user_id=str(db_user.id),
                email=email_clean,
                password_hash=dummy_hash,
                password_salt=dummy_salt,
                role=role,
                role_status=role_status,
                requested_role=pending_role,
                org_name=org_name,
                subscription_tier=tier,
                created_at=db_user.created_at,
                is_active=True,
                token_version=db_user.token_version,
            )
        except Exception as exc:
            log.error("google_oauth_db_create_failed", error_type=type(exc).__name__)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication service unavailable: unable to store account record.",
            ) from exc
    else:
        user_record = existing_record
        if not settings.is_production and email_clean in USER_REGISTRY and get_user_by_email(email_clean) is None:
            _materialize_dev_user_in_db(existing_record)

        if apply_provisioned_promotion and existing_record.role != role:
            try:
                updated = update_user_role(
                    email=email_clean,
                    role=role.value,
                    subscription_tier=tier.value,
                    role_status="active",
                    clear_requested_role=True,
                    approved_by="provisioning-record",
                    bump_token_version=False,
                )
                if updated is not None:
                    user_record = get_user_record_strict(email_clean) or existing_record
            except Exception as exc:
                log.error("google_oauth_db_provision_sync_failed", error_type=type(exc).__name__)
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Authentication service unavailable.",
                ) from exc
        elif role == UserRole.PUBLIC and pending_role == UserRole.JOURNALIST and existing_record.requested_role != UserRole.JOURNALIST:
            try:
                set_user_requested_role(email_clean, UserRole.JOURNALIST.value, "pending_approval")
                user_record = get_user_record_strict(email_clean) or existing_record
            except Exception as exc:
                log.error("google_oauth_pending_request_failed", error_type=type(exc).__name__)
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Authentication service unavailable.",
                ) from exc

    return _build_token_response(user_record)


@auth_router.post(
    "/oauth/callback",
    response_model=TokenResponse,
    summary="Exchange OAuth authorization code for stakeholder JWT session",
)
def oauth_callback(payload: OAuthCallbackRequest) -> TokenResponse:
    """Executes OAuth 2.0 authorization code exchange."""
    if payload.provider == "google":
        if not payload.redirect_uri:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="redirect_uri is required for Google OAuth callbacks.",
            )
        validated_verifier = _validate_pkce_verifier(payload.code_verifier)
        return google_oauth_callback(
            GoogleOAuthRequest(
                code=payload.code,
                redirect_uri=payload.redirect_uri,
                role=payload.role or "public",
                code_verifier=validated_verifier,
            )
        )

    if settings.is_production or not getattr(settings, "allow_mock_oauth", False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mock OAuth authorization codes are disabled in this environment.",
        )

    role: UserRole = (
        UserRole(payload.role)
        if payload.role and payload.role not in ("general", "public")
        else UserRole.PUBLIC
        if payload.role in ("general", "public")
        else (
            UserRole.GOVT_OFFICER
            if payload.provider == "govid"
            else UserRole.ENTERPRISE_ADMIN
            if payload.provider == "github"
            else UserRole.PUBLIC
        )
    )
    email = f"oauth-{payload.provider}-{payload.code[:6]}@moodylens.auth"

    user_record = get_user_record_strict(email)
    if not user_record:
        dummy_h, dummy_s = hash_password(secrets.token_hex(32))
        tier = ROLE_TIER_MAPPING.get(role, SubscriptionTier.COMMUNITY)
        db_user = create_user(
            email=email,
            password_hash=dummy_h,
            password_salt=dummy_s,
            role=role.value,
            org_name=f"OAuth ({payload.provider.title()} SSO)",
            subscription_tier=tier.value,
            is_active=True,
            role_status="active",
        )
        user_record = UserRecord(
            user_id=str(db_user.id),
            email=email,
            password_hash=dummy_h,
            password_salt=dummy_s,
            role=role,
            role_status="active",
            org_name=db_user.org_name,
            subscription_tier=tier,
            created_at=db_user.created_at,
            is_active=True,
            token_version=db_user.token_version,
        )

    return _build_token_response(user_record)


# -----------------------------------------------------------------------------
# Administrative Provisioning, Role Approval, and Moderation Endpoints
# -----------------------------------------------------------------------------


@auth_router.post(
    "/admin/users/approve-journalist",
    response_model=UserProfile,
    summary="Approve or reject a pending journalist role request",
)
def admin_approve_journalist(
    req: AdminApproveJournalistRequest,
    actor: UserContext = Depends(require_role(UserRole.ENTERPRISE_ADMIN, UserRole.GOVT_OFFICER)),
) -> UserProfile:
    """Authoritative approval workflow required before granting Journalist Pro permissions."""
    target_email = req.email.strip().lower()
    target = get_user_record_strict(target_email)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found.")

    if not settings.is_production and target_email in USER_REGISTRY:
        _materialize_dev_user_in_db(target)

    if effective_user_role(target) in (UserRole.ENTERPRISE_ADMIN, UserRole.GOVT_OFFICER):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot alter higher-privilege account via journalist approval.",
        )

    with session_scope() as s:
        if req.approved:
            new_role = UserRole.JOURNALIST
            new_tier = ROLE_TIER_MAPPING[new_role]
            upsert_role_provisioning(
                email=target_email,
                approved_role=new_role.value,
                approved_by=actor.email,
                org_name=req.org_name or target.org_name,
                is_active=True,
                session=s,
            )
            updated = update_user_role(
                email=target_email,
                role=new_role.value,
                org_name=req.org_name,
                subscription_tier=new_tier.value,
                role_status="active",
                clear_requested_role=True,
                approved_by=actor.email,
                bump_token_version=True,
                session=s,
            )
        else:
            deactivate_role_provisioning(
                email=target_email,
                approved_by=actor.email,
                approved_role=UserRole.JOURNALIST.value,
                session=s,
            )
            updated = update_user_role(
                email=target_email,
                role=UserRole.PUBLIC.value,
                subscription_tier=SubscriptionTier.COMMUNITY.value,
                role_status="rejected",
                clear_requested_role=True,
                approved_by=actor.email,
                bump_token_version=True,
                session=s,
            )

        if updated is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found.")
    refreshed = get_user_record_strict(target_email)
    assert refreshed is not None
    eff_role = effective_user_role(refreshed)
    return UserProfile(
        user_id=refreshed.user_id,
        email=refreshed.email,
        role=eff_role.value,  # type: ignore[arg-type]
        role_status=refreshed.role_status,  # type: ignore[arg-type]
        requested_role=refreshed.requested_role.value if refreshed.requested_role else None,  # type: ignore[arg-type]
        org_name=refreshed.org_name,
        subscription_tier=ROLE_TIER_MAPPING[eff_role].value,  # type: ignore[arg-type]
        permissions=sorted(list(ROLE_PERMISSIONS[eff_role])),
        is_anonymous=False,
    )


@auth_router.post(
    "/admin/users/role",
    response_model=UserProfile,
    summary="Assign or downgrade a user role (invalidates stale JWTs)",
)
def admin_assign_role(
    req: AdminRoleAssignRequest,
    actor: UserContext = Depends(require_role(UserRole.ENTERPRISE_ADMIN, UserRole.GOVT_OFFICER)),
) -> UserProfile:
    """Authoritative administrative role assignment and downgrade endpoint."""
    target_email = req.email.strip().lower()
    target_role = UserRole(req.role)

    if target_role == UserRole.GOVT_OFFICER:
        if actor.role != UserRole.GOVT_OFFICER:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only an authorized Government Official administrator may grant government clearance.",
            )
        if not is_valid_government_email(target_email):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Target account does not meet government eligibility requirements.",
            )

    existing = get_user_record_strict(target_email)
    if existing is not None:
        if not settings.is_production and target_email in USER_REGISTRY:
            _materialize_dev_user_in_db(existing)
        if existing.role == UserRole.GOVT_OFFICER and actor.role != UserRole.GOVT_OFFICER:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient privilege to modify a Government Official account.",
            )

    with session_scope() as s:
        upsert_role_provisioning(
            email=target_email,
            approved_role=target_role.value,
            approved_by=actor.email,
            org_name=req.org_name,
            is_active=(target_role != UserRole.PUBLIC),
            session=s,
        )

        if existing is None:
            dummy_h, dummy_s = hash_password(secrets.token_hex(32))
            tier = ROLE_TIER_MAPPING[target_role]
            db_user = create_user(
                email=target_email,
                password_hash=dummy_h,
                password_salt=dummy_s,
                role=target_role.value,
                org_name=req.org_name,
                subscription_tier=tier.value,
                is_active=True,
                role_status="active",
                approved_by=actor.email,
                approved_at=datetime.now(UTC),
                session=s,
            )
            eff_role = target_role
            return UserProfile(
                user_id=str(db_user.id),
                email=db_user.email,
                role=eff_role.value,  # type: ignore[arg-type]
                role_status="active",
                requested_role=None,
                org_name=db_user.org_name,
                subscription_tier=tier.value,  # type: ignore[arg-type]
                permissions=sorted(list(ROLE_PERMISSIONS[eff_role])),
                is_anonymous=False,
            )

        tier = ROLE_TIER_MAPPING[target_role]
        update_user_role(
            email=target_email,
            role=target_role.value,
            org_name=req.org_name,
            subscription_tier=tier.value,
            role_status="active",
            clear_requested_role=True,
            approved_by=actor.email,
            bump_token_version=True,
            session=s,
        )
    refreshed = get_user_record_strict(target_email)
    assert refreshed is not None
    eff_role = effective_user_role(refreshed)
    return UserProfile(
        user_id=refreshed.user_id,
        email=refreshed.email,
        role=eff_role.value,  # type: ignore[arg-type]
        role_status=refreshed.role_status,  # type: ignore[arg-type]
        requested_role=None,
        org_name=refreshed.org_name,
        subscription_tier=ROLE_TIER_MAPPING[eff_role].value,  # type: ignore[arg-type]
        permissions=sorted(list(ROLE_PERMISSIONS[eff_role])),
        is_anonymous=False,
    )


@auth_router.post(
    "/admin/users/status",
    summary="Activate or deactivate a user account (invalidates active sessions)",
)
def admin_set_user_status(
    req: AdminUserStatusRequest,
    actor: UserContext = Depends(require_role(UserRole.ENTERPRISE_ADMIN, UserRole.GOVT_OFFICER)),
) -> dict[str, Any]:
    target_email = req.email.strip().lower()
    if target_email == actor.email and not req.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own active account.",
        )

    existing = get_user_record_strict(target_email)
    if existing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found.")
    if not settings.is_production and target_email in USER_REGISTRY:
        _materialize_dev_user_in_db(existing)
    if existing.role == UserRole.GOVT_OFFICER and actor.role != UserRole.GOVT_OFFICER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient privilege to modify a Government Official account.",
        )

    updated = set_user_active_status(target_email, is_active=req.is_active)
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found.")
    return {
        "email": updated.email,
        "is_active": updated.is_active,
        "token_version": updated.token_version,
    }


# -----------------------------------------------------------------------------
# Protected Stakeholder Route Verifications (RBAC Demonstrations)
# -----------------------------------------------------------------------------

@auth_router.get(
    "/protected/public",
    summary="Verify Public Community Access Tier",
)
def public_endpoint(user: UserContext = Depends(get_optional_user)) -> dict[str, Any]:
    """Accessible by anyone including anonymous zero-login guests."""
    return {
        "status": "access_granted",
        "tier": "community",
        "caller_role": user.role.value,
        "is_anonymous": user.is_anonymous,
        "unlocked_features": ["rapid_triage", "tamper_score", "extension_check"],
    }


@auth_router.get(
    "/protected/journalist",
    summary="Verify Journalist Pro Access Tier",
)
def journalist_endpoint(
    user: UserContext = Depends(require_role(UserRole.JOURNALIST, UserRole.ENTERPRISE_ADMIN, UserRole.GOVT_OFFICER)),
) -> dict[str, Any]:
    """Accessible by Journalist, Enterprise Admin, and Government Officer."""
    return {
        "status": "access_granted",
        "tier": "journalist_pro",
        "caller": user.email,
        "role": user.role.value,
        "unlocked_features": ["gradcam_heatmap", "pdf_dossier", "c2pa_provenance"],
    }


@auth_router.get(
    "/protected/enterprise",
    summary="Verify Enterprise Suite Access Tier",
)
def enterprise_endpoint(
    user: UserContext = Depends(require_role(UserRole.ENTERPRISE_ADMIN, UserRole.GOVT_OFFICER)),
) -> dict[str, Any]:
    """Accessible by Enterprise Admin and Government Officer."""
    return {
        "status": "access_granted",
        "tier": "enterprise_suite",
        "caller": user.email,
        "role": user.role.value,
        "unlocked_features": ["telemetry_capture", "issue_warning", "escalate_govt", "batch_scan"],
    }


@auth_router.get(
    "/protected/government",
    summary="Verify Sovereign GovTech Access Tier",
)
def government_endpoint(
    user: UserContext = Depends(require_role(UserRole.GOVT_OFFICER)),
) -> dict[str, Any]:
    """Exclusively accessible by Government Cyber Crime Authority."""
    return {
        "status": "access_granted",
        "tier": "sovereign_govtech",
        "caller": user.email,
        "role": user.role.value,
        "unlocked_features": [
            "national_threat_feed",
            "case_management",
            "statutory_tagging_it_act",
            "section_69a_takedown",
            "court_evidence_export",
        ],
    }
