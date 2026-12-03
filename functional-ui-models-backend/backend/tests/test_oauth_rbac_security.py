"""Regression and security tests for authoritative RBAC, live JWT validation, and Google OAuth."""

from __future__ import annotations

import logging
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta, timezone
from unittest.mock import Mock, patch

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app.api import auth_routes
from app.core.auth import (
    UserRecord,
    UserRole,
    create_access_token,
    create_refresh_token,
    hash_password,
)
from app.core.config import Settings, settings
from app.services.users import (
    create_user,
    delete_user_by_email,
    get_role_provisioning,
    set_user_active_status,
    update_user_role,
    upsert_role_provisioning,
)
from scripts import provision_user

UTC = timezone.utc
VALID_PKCE_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"


class _FakeJWKKey:
    def __init__(self, key):
        self.key = key


class _FakeJWKSClient:
    def __init__(self, public_key):
        self.public_key = public_key

    def get_signing_key_from_jwt(self, _token: str):
        return _FakeJWKKey(self.public_key)


@pytest.fixture(scope="module")
def google_rsa_keys():
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return priv, priv.public_key()


def _signed_google_id_token(
    priv_key,
    *,
    client_id: str,
    email: str,
    sub: str = "google-sub-1",
    name: str = "Test User",
    hd: str | None = None,
    email_verified: bool = True,
    exp_offset: int = 3600,
) -> str:
    now = int(time.time())
    payload = {
        "sub": sub,
        "iss": "https://accounts.google.com",
        "aud": client_id,
        "email": email,
        "name": name,
        "email_verified": email_verified,
        "iat": now,
        "exp": now + exp_offset,
    }
    if hd:
        payload["hd"] = hd
    return jwt.encode(payload, priv_key, algorithm="RS256")


def _configure_google_env(monkeypatch, client_id="google-client-test-123", client_secret="google-secret-test-xyz"):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", client_id)
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", client_secret)


class _FakeHttpClient:
    def __init__(self, post_fn):
        self._post_fn = post_fn

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def post(self, url, **kwargs):
        return self._post_fn(url, **kwargs)


def _mock_google_exchange(monkeypatch, google_rsa_keys, *, email: str, hd: str | None = None, name: str = "User"):
    priv, pub = google_rsa_keys
    client_id = "google-client-test-123"
    _configure_google_env(monkeypatch, client_id=client_id)
    id_tok = _signed_google_id_token(priv, client_id=client_id, email=email, name=name, hd=hd)

    ok_resp = Mock(status_code=200)
    ok_resp.json.return_value = {"id_token": id_tok, "access_token": "google-access-secret-should-not-log"}

    captured: dict = {}

    def fake_post(url, *, data=None, headers=None, **_kwargs):
        captured["url"] = url
        captured["data"] = dict(data or {})
        captured["headers"] = dict(headers or {})
        return ok_resp

    monkeypatch.setattr(auth_routes, "_google_jwks_client", _FakeJWKSClient(pub))
    monkeypatch.setattr(auth_routes, "_google_http_client", lambda: _FakeHttpClient(fake_post))
    return captured


# ---------------------------------------------------------------------------
# 1. Google OAuth RBAC Policy (Real ID token signature + server provisioning)
# ---------------------------------------------------------------------------


def test_google_oauth_normal_public_login(client: TestClient, monkeypatch, google_rsa_keys):
    """[MOCKED HTTP + REAL RS256 ID TOKEN] Normal public Google login issues community role & forwards PKCE."""
    captured = _mock_google_exchange(monkeypatch, google_rsa_keys, email="citizen@gmail.com", name="Citizen One")

    res = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/real-google-auth-code-001",
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["user"]["email"] == "citizen@gmail.com"
    assert data["user"]["role"] == "public"
    assert data["user"]["role_status"] == "active"
    assert data["user"]["subscription_tier"] == "community"
    assert captured["data"]["redirect_uri"] == "https://mad-eye-moody-lens.vercel.app/oauth/callback"
    assert captured["data"]["code_verifier"] == VALID_PKCE_VERIFIER


def test_google_oauth_journalist_without_approval_stays_pending_public(client: TestClient, monkeypatch, google_rsa_keys):
    """Selecting Journalist in UI must NOT immediately grant journalist permissions without approval."""
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="freelancer@press.org", hd="press.org")

    res = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-code-journo-1",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "journalist",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["user"]["role"] == "public"
    assert body["user"]["role_status"] == "pending_approval"
    assert body["user"]["requested_role"] == "journalist"
    assert body["user"]["subscription_tier"] == "community"
    assert "analyze:heatmap" not in body["user"]["permissions"]

    # Token must NOT grant access to journalist-only route yet
    tok = body["access_token"]
    assert client.get("/api/v1/auth/protected/journalist", headers={"Authorization": f"Bearer {tok}"}).status_code == 403

    # Approve via authorized enterprise administrator workflow
    ent_tok = client.post(
        "/api/v1/auth/login",
        json={"email": "moderator@meta-safety.internal", "password": "Enterprise123!"},
    ).json()["access_token"]
    approve_res = client.post(
        "/api/v1/auth/admin/users/approve-journalist",
        json={"email": "freelancer@press.org", "approved": True, "org_name": "Verified Press Desk"},
        headers={"Authorization": f"Bearer {ent_tok}"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["role"] == "journalist"
    assert approve_res.json()["role_status"] == "active"

    # Subsequent Google login retains verified journalist role cleanly
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="freelancer@press.org", hd="press.org")
    relogin = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-code-journo-2",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "public",  # Must NOT downgrade existing verified journalist
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert relogin.status_code == 200
    assert relogin.json()["user"]["role"] == "journalist"
    assert client.get(
        "/api/v1/auth/protected/journalist",
        headers={"Authorization": f"Bearer {relogin.json()['access_token']}"},
    ).status_code == 200


def test_google_oauth_unapproved_gov_suffix_rejected_403_without_rule_leak(client: TestClient, monkeypatch, google_rsa_keys):
    """A .gov.in/.nic.in domain suffix alone must NOT grant govt_officer without server provisioning."""
    _mock_google_exchange(
        monkeypatch,
        google_rsa_keys,
        email="unapproved.clerk@nic.in",
        hd="nic.in",
        name="Unprovisioned Clerk",
    )

    res = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-unprovisioned-gov",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "govt_officer",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert res.status_code == 403
    err = res.json()["error"]
    assert "not authorized for Government Official access" in err
    # Never expose internal suffix allowlist or rules
    assert ".gov.in" not in err and ".nic.in" not in err


def test_google_oauth_provisioned_gov_allowed_and_domain_still_checked(client: TestClient, monkeypatch, google_rsa_keys):
    """Both explicit provisioning AND eligible gov domain are required for govt_officer."""
    # Even if provisioned as govt_officer, a non-gov domain (gmail.com) must still be denied (eligibility check).
    upsert_role_provisioning(
        email="misprovisioned@gmail.com",
        approved_role="govt_officer",
        approved_by="cli-operator",
        org_name="Personal",
    )
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="misprovisioned@gmail.com")
    denied = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-misprovisioned-gov",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "govt_officer",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert denied.status_code == 403

    # Properly provisioned official government email succeeds
    assert provision_user.main(["--email", "director@nic.in", "--role", "govt_officer", "--org", "NIC Security"]) == 0
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="director@nic.in", hd="nic.in")
    ok = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-approved-gov",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "govt_officer",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert ok.status_code == 200
    assert ok.json()["user"]["role"] == "govt_officer"
    assert ok.json()["user"]["subscription_tier"] == "sovereign_govtech"


def test_google_oauth_unprovisioned_enterprise_denied_and_existing_admin_not_downgraded(
    client: TestClient, monkeypatch, google_rsa_keys
):
    """Unprovisioned enterprise_admin is denied (403); existing admin logging in as public keeps admin role."""
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="outsider@company.com", hd="company.com")
    denied = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-unprovisioned-ent",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "enterprise_admin",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert denied.status_code == 403

    # Provision enterprise_admin via server CLI / workflow
    assert (
        provision_user.main(
            ["--email", "lead@trustsafety.org", "--role", "enterprise_admin", "--org", "TrustOps"]
        )
        == 0
    )
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="lead@trustsafety.org", hd="trustsafety.org")
    admin_login = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-admin-1",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "enterprise_admin",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert admin_login.status_code == 200
    assert admin_login.json()["user"]["role"] == "enterprise_admin"

    # Existing admin logging in again with requested role="public" must NOT be downgraded!
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="lead@trustsafety.org", hd="trustsafety.org")
    relogin = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-admin-2",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "public",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert relogin.status_code == 200
    assert relogin.json()["user"]["role"] == "enterprise_admin"
    assert relogin.json()["user"]["subscription_tier"] == "enterprise_suite"

    # Verify DB user stays enterprise_admin
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {relogin.json()['access_token']}"})
    assert me_res.status_code == 200
    assert me_res.json()["role"] == "enterprise_admin"


# ---------------------------------------------------------------------------
# 2. Live DB Authorization & Stale JWT / Refresh Token Tests (Section D)
# ---------------------------------------------------------------------------


def _create_db_user_with_tokens(email: str, role: str = "journalist", tier: str = "journalist_pro"):
    h, s = hash_password("SecretPass123!")
    db_user = create_user(
        email=email,
        password_hash=h,
        password_salt=s,
        role=role,
        subscription_tier=tier,
        role_status="active",
        is_active=True,
    )
    rec = UserRecord(
        user_id=str(db_user.id),
        email=email,
        password_hash=h,
        password_salt=s,
        role=UserRole(role),
        role_status="active",
        subscription_tier=db_user.subscription_tier,
        is_active=True,
        token_version=db_user.token_version,
    )
    return create_access_token(rec), create_refresh_token(rec)


def test_stale_jwt_invalidated_on_deactivation_downgrade_deletion_and_refresh(client: TestClient):
    """Existing access and refresh tokens stop working immediately on deactivation, role downgrade, or user deletion."""
    email = "reporter.lifecycle@news.org"
    access_tok, refresh_tok = _create_db_user_with_tokens(email, role="journalist", tier="journalist_pro")
    headers = {"Authorization": f"Bearer {access_tok}"}

    assert client.get("/api/v1/auth/protected/journalist", headers=headers).status_code == 200

    # 1. Downgrade role from journalist -> public: old JWT must fail immediately (401 due to token_version bump)
    update_user_role(
        email=email,
        role="public",
        subscription_tier="community",
        role_status="active",
        approved_by="admin",
        bump_token_version=True,
    )
    assert client.get("/api/v1/auth/protected/journalist", headers=headers).status_code == 401
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_tok}).status_code == 401

    # Fresh login reflects downgraded public role & cannot hit journalist route
    login_res = client.post("/api/v1/auth/login", json={"email": email, "password": "SecretPass123!"})
    assert login_res.status_code == 200
    assert login_res.json()["user"]["role"] == "public"
    new_tok = login_res.json()["access_token"]
    new_ref = login_res.json()["refresh_token"]
    assert client.get("/api/v1/auth/protected/journalist", headers={"Authorization": f"Bearer {new_tok}"}).status_code == 403

    # 2. Deactivate user after token issuance: old access & refresh must fail
    set_user_active_status(email, is_active=False)
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {new_tok}"}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": new_ref}).status_code == 401

    # 3. Reactivate and delete user: access token must be rejected
    set_user_active_status(email, is_active=True)
    relog = client.post("/api/v1/auth/login", json={"email": email, "password": "SecretPass123!"}).json()
    del_headers = {"Authorization": f"Bearer {relog['access_token']}"}
    assert client.get("/api/v1/auth/me", headers=del_headers).status_code == 200
    assert delete_user_by_email(email) is True
    assert client.get("/api/v1/auth/me", headers=del_headers).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": relog["refresh_token"]}).status_code == 401


def test_logout_revokes_both_access_and_refresh_tokens(client: TestClient):
    """Logging out with access + refresh token revokes both in Redis."""
    email = "logout.both@news.org"
    reg = client.post("/api/v1/auth/register", json={"email": email, "password": "Pass123!", "role": "public"})
    assert reg.status_code == 201
    data = reg.json()
    acc = data["access_token"]
    ref = data["refresh_token"]

    res = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {acc}"},
        json={"refresh_token": ref},
    )
    assert res.status_code == 200
    assert res.json()["was_anonymous"] is False
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {acc}"}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": ref}).status_code == 401


def test_logout_revokes_valid_refresh_when_access_is_expired(client: TestClient):
    """An expired access token must not prevent a valid refresh token from being revoked."""
    email = "logout.exp.acc@news.org"
    h, s = hash_password("Pass123!")
    db_user = create_user(email=email, password_hash=h, password_salt=s, role="public", subscription_tier="community")
    rec = UserRecord(
        user_id=str(db_user.id),
        email=email,
        password_hash=h,
        password_salt=s,
        role=UserRole.PUBLIC,
        token_version=db_user.token_version,
    )
    expired_access = create_access_token(rec, expires_delta=timedelta(seconds=-30))
    valid_refresh = create_refresh_token(rec)

    res = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {expired_access}"},
        json={"refresh_token": valid_refresh},
    )
    assert res.status_code == 200
    assert res.json()["was_anonymous"] is False
    # Valid refresh token MUST be revoked even though the access token was already expired.
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": valid_refresh}).status_code == 401


def test_logout_revokes_valid_access_when_refresh_is_expired(client: TestClient):
    """An expired refresh token must not prevent a valid access token from being revoked."""
    email = "logout.exp.ref@news.org"
    h, s = hash_password("Pass123!")
    db_user = create_user(email=email, password_hash=h, password_salt=s, role="public", subscription_tier="community")
    rec = UserRecord(
        user_id=str(db_user.id),
        email=email,
        password_hash=h,
        password_salt=s,
        role=UserRole.PUBLIC,
        token_version=db_user.token_version,
    )
    valid_access = create_access_token(rec)
    expired_refresh = create_refresh_token(rec, expires_delta=timedelta(seconds=-30))

    res = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {valid_access}"},
        json={"refresh_token": expired_refresh},
    )
    assert res.status_code == 200
    assert res.json()["was_anonymous"] is False
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {valid_access}"}).status_code == 401


def test_logout_handles_malformed_token_without_skipping_other_token(client: TestClient):
    """Malformed access or refresh tokens must be safely ignored so the valid sibling token still revokes."""
    email = "logout.malformed@news.org"
    reg = client.post("/api/v1/auth/register", json={"email": email, "password": "Pass123!", "role": "public"})
    assert reg.status_code == 201
    acc = reg.json()["access_token"]
    ref = reg.json()["refresh_token"]

    # 1. Malformed access token + valid refresh token -> refresh must still revoke
    res1 = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": "Bearer not.a.valid.jwt"},
        json={"refresh_token": ref},
    )
    assert res1.status_code == 200
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": ref}).status_code == 401

    # 2. Valid access token + malformed refresh token -> access must still revoke
    res2 = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {acc}"},
        json={"refresh_token": "malformed-refresh-token"},
    )
    assert res2.status_code == 200
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {acc}"}).status_code == 401


def test_logout_fails_closed_503_when_redis_unavailable(client: TestClient, monkeypatch):
    """In production, Redis failure during logout revocation fails closed with HTTP 503."""
    monkeypatch.setenv("MML_JWT_SECRET", "prod-test-secret-key-at-least-32-characters-long!")
    monkeypatch.setattr(settings, "env", "production")

    rec = UserRecord(
        user_id="usr-logout-redis",
        email="logout.redis@news.org",
        password_hash="h",
        password_salt="s",
        role=UserRole.PUBLIC,
        token_version=1,
    )
    expired_access = create_access_token(rec, expires_delta=timedelta(seconds=-30))
    valid_refresh = create_refresh_token(rec)

    with patch("app.core.auth.get_redis", side_effect=RuntimeError("Redis connection refused")):
        res = client.post(
            "/api/v1/auth/logout",
            headers={"Authorization": f"Bearer {expired_access}"},
            json={"refresh_token": valid_refresh},
        )
    assert res.status_code == 503
    assert "unable to persist token revocation" in res.json()["error"].lower()


def test_expired_jwt_and_db_failure_fail_closed(client: TestClient):
    """Expired access tokens return 401 and DB outage during auth fails closed with 503."""
    email = "db.outage.user@news.org"
    h, s = hash_password("Pass123!")
    create_user(email=email, password_hash=h, password_salt=s, role="journalist", subscription_tier="journalist_pro")
    rec = UserRecord(
        user_id="usr-expired",
        email=email,
        password_hash=h,
        password_salt=s,
        role=UserRole.JOURNALIST,
    )
    expired = create_access_token(rec, expires_delta=timedelta(seconds=-10))
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401

    valid = create_access_token(rec)
    with patch("app.services.users.get_user_by_email", side_effect=RuntimeError("db down")):
        res = client.get("/api/v1/auth/protected/journalist", headers={"Authorization": f"Bearer {valid}"})
        assert res.status_code == 503
        ref_tok = create_refresh_token(rec)
        ref_res = client.post("/api/v1/auth/refresh", json={"refresh_token": ref_tok})
        assert ref_res.status_code == 503


# ---------------------------------------------------------------------------
# 3. Google OAuth Config, Redirect URI, & Outbound DNS/Error Handling
# ---------------------------------------------------------------------------


def test_google_oauth_config_missing_and_invalid_redirect_uri(client: TestClient, monkeypatch):
    """Missing GOOGLE_CLIENT_SECRET or disallowed redirect_uri fails closed without hardcoded fallback."""
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    monkeypatch.delenv("GOOGLE_CLIENT_SECRET", raising=False)
    monkeypatch.delenv("MML_GOOGLE_CLIENT_ID", raising=False)
    monkeypatch.delenv("MML_GOOGLE_CLIENT_SECRET", raising=False)
    monkeypatch.setattr(settings, "google_client_id", "")
    monkeypatch.setattr(settings, "google_client_secret", "")
    assert auth_routes.is_google_oauth_configured() is False

    unconfigured = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/real-code-without-config",
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert unconfigured.status_code == 503
    assert "not configured" in unconfigured.json()["error"].lower()

    # Now configure credentials, but pass untrusted redirect_uri
    _configure_google_env(monkeypatch)
    bad_redir = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/real-code-bad-redirect",
            "redirect_uri": "https://evil.example.com/oauth/callback",
            "role": "public",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert bad_redir.status_code == 400
    assert "redirect URI is not authorized" in bad_redir.json()["error"]


def test_google_oauth_dns_and_http_errors_fail_safely_no_retries_or_secret_logs(
    client: TestClient, monkeypatch, caplog
):
    """DNS/network errors (e.g. 'lookup oauth2.googleapis.com: no such host') fail closed without retries or leaking secrets."""
    secret = "super-sensitive-client-secret-value"
    auth_code = "4/sensitive-one-time-auth-code"
    _configure_google_env(monkeypatch, client_secret=secret)

    # 1. DNS failure (single attempt, no retry loop, HTTP 503)
    post_mock = Mock(side_effect=httpx.ConnectError("lookup oauth2.googleapis.com: no such host"))
    monkeypatch.setattr(auth_routes, "_google_http_client", lambda: _FakeHttpClient(post_mock))

    with caplog.at_level(logging.INFO):
        dns_res = client.post(
            "/api/v1/auth/oauth/google",
            json={
                "code": auth_code,
                "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
                "role": "public",
                "code_verifier": VALID_PKCE_VERIFIER,
            },
        )
    assert dns_res.status_code == 503
    assert "oauth2.googleapis.com" in dns_res.json()["error"]
    assert post_mock.call_count == 1
    assert secret not in dns_res.text and auth_code not in dns_res.text
    assert secret not in caplog.text and auth_code not in caplog.text

    # 2. Upstream redirect_uri_mismatch from Google
    redir_err = Mock(status_code=400)
    redir_err.json.return_value = {"error": "redirect_uri_mismatch", "error_description": "Bad redirect URI"}
    monkeypatch.setattr(auth_routes, "_google_http_client", lambda: _FakeHttpClient(Mock(return_value=redir_err)))
    bad_uri_resp = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": auth_code,
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert bad_uri_resp.status_code == 400
    assert "redirect URI mismatch" in bad_uri_resp.json()["error"]

    # 3. Upstream invalid_client from Google (mismatched secret)
    bad_secret = Mock(status_code=401)
    bad_secret.json.return_value = {"error": "invalid_client", "error_description": "Unauthorized"}
    monkeypatch.setattr(auth_routes, "_google_http_client", lambda: _FakeHttpClient(Mock(return_value=bad_secret)))
    inv_client_resp = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": auth_code,
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert inv_client_resp.status_code == 502
    assert secret not in inv_client_resp.text


def test_google_jwks_dns_failure_returns_503(monkeypatch, google_rsa_keys):
    """JWKS connectivity errors fail safely with 503 rather than misreporting bad user credentials."""
    monkeypatch.setattr(settings, "env", "production")
    failing_jwks = Mock()
    failing_jwks.get_signing_key_from_jwt.side_effect = jwt.PyJWKClientConnectionError("DNS error", socket.gaierror())
    priv, _ = google_rsa_keys
    tok = _signed_google_id_token(priv, client_id="cid", email="user@gmail.com")
    with pytest.raises(auth_routes.HTTPException) as exc:
        auth_routes.verify_google_id_token(tok, expected_client_id="cid", jwks_client=failing_jwks)
    assert exc.value.status_code == 503


def test_rejected_journalist_deactivates_provisioning_and_cannot_regain_via_google_login(
    client: TestClient, monkeypatch, google_rsa_keys
):
    """Rejecting an approved journalist must deactivate role_provisionings atomically and prevent privilege restoration."""
    email = "approved.then.rejected@press.org"
    ent_tok = client.post(
        "/api/v1/auth/login",
        json={"email": "moderator@meta-safety.internal", "password": "Enterprise123!"},
    ).json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {ent_tok}"}

    # 1. User signs up as journalist via Google -> initially pending public
    _mock_google_exchange(monkeypatch, google_rsa_keys, email=email, hd="press.org")
    first_login = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/journo-reject-step1",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "journalist",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert first_login.status_code == 200
    assert first_login.json()["user"]["role"] == "public"

    # 2. Admin approves journalist -> creates active RoleProvisioning row and grants journalist role
    approved = client.post(
        "/api/v1/auth/admin/users/approve-journalist",
        json={"email": email, "approved": True, "org_name": "Press Desk"},
        headers=admin_headers,
    )
    assert approved.status_code == 200
    assert approved.json()["role"] == "journalist"
    prov = get_role_provisioning(email)
    assert prov is not None and prov.approved_role == "journalist" and prov.is_active is True

    # 3. Admin later rejects journalist -> must deactivate RoleProvisioning atomically
    rejected = client.post(
        "/api/v1/auth/admin/users/approve-journalist",
        json={"email": email, "approved": False},
        headers=admin_headers,
    )
    assert rejected.status_code == 200
    assert rejected.json()["role"] == "public"
    assert rejected.json()["role_status"] == "rejected"
    assert get_role_provisioning(email) is None

    # 4. Subsequent Google logins (both role="public" and role="journalist") must NEVER restore active journalist role
    _mock_google_exchange(monkeypatch, google_rsa_keys, email=email, hd="press.org")
    relogin_public = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/journo-reject-step4a",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "public",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert relogin_public.status_code == 200
    assert relogin_public.json()["user"]["role"] == "public"
    assert relogin_public.json()["user"]["role_status"] == "rejected"
    assert (
        client.get(
            "/api/v1/auth/protected/journalist",
            headers={"Authorization": f"Bearer {relogin_public.json()['access_token']}"},
        ).status_code
        == 403
    )

    _mock_google_exchange(monkeypatch, google_rsa_keys, email=email, hd="press.org")
    relogin_journo = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/journo-reject-step4b",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "journalist",
            "code_verifier": VALID_PKCE_VERIFIER,
        },
    )
    assert relogin_journo.status_code == 200
    assert relogin_journo.json()["user"]["role"] == "public"
    assert relogin_journo.json()["user"]["role_status"] == "pending_approval"
    assert (
        client.get(
            "/api/v1/auth/protected/journalist",
            headers={"Authorization": f"Bearer {relogin_journo.json()['access_token']}"},
        ).status_code
        == 403
    )


def test_admin_approve_journalist_rejection_rolls_back_atomically_on_failure(client: TestClient):
    """If role update fails during journalist rejection, RoleProvisioning must remain untouched."""
    email = "atomic.rollback@press.org"
    ent_tok = client.post(
        "/api/v1/auth/login",
        json={"email": "moderator@meta-safety.internal", "password": "Enterprise123!"},
    ).json()["access_token"]
    h, s = hash_password("Pass123!")
    create_user(email=email, password_hash=h, password_salt=s, role="journalist", subscription_tier="journalist_pro")
    upsert_role_provisioning(email=email, approved_role="journalist", approved_by="admin", is_active=True)

    with patch("app.api.auth_routes.update_user_role", side_effect=RuntimeError("db write error")):
        with pytest.raises(RuntimeError):
            client.post(
                "/api/v1/auth/admin/users/approve-journalist",
                json={"email": email, "approved": False},
                headers={"Authorization": f"Bearer {ent_tok}"},
            )

    # Because deactivate_role_provisioning & update_user_role share one session_scope transaction,
    # active provisioning was rolled back and not left half-committed.
    prov = get_role_provisioning(email)
    assert prov is not None and prov.is_active is True


def test_concurrent_refresh_single_use_atomic_consumption(client: TestClient):
    """Concurrent /refresh requests using the same refresh token allow strictly ONE winner and reject all others with 401."""
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "journalist@reuters-factcheck.org", "password": "Journalist123!"},
    )
    assert login_res.status_code == 200
    refresh_token = login_res.json()["refresh_token"]

    def _call_refresh(_idx: int) -> int:
        res = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
        return res.status_code

    with ThreadPoolExecutor(max_workers=8) as pool:
        statuses = list(pool.map(_call_refresh, range(8)))

    assert statuses.count(200) == 1, f"Expected strictly 1 winner, got {statuses}"
    assert statuses.count(401) == 7, f"Expected all competing requests to return 401, got {statuses}"
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token}).status_code == 401


def test_google_oauth_enforces_mandatory_valid_pkce_verifier(client: TestClient, monkeypatch):
    """Missing, short, overlong, or malformed PKCE code_verifier is rejected before calling Google."""
    _configure_google_env(monkeypatch)
    post_mock = Mock()
    monkeypatch.setattr(auth_routes, "_google_http_client", lambda: _FakeHttpClient(post_mock))

    # 1. Missing code_verifier
    missing = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/code-no-pkce",
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
        },
    )
    assert missing.status_code == 422

    # 2. Too short (<43 chars)
    too_short = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/code-short-pkce",
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
            "code_verifier": "short-verifier",
        },
    )
    assert too_short.status_code == 422

    # 3. Invalid characters
    bad_chars = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/code-badchar-pkce",
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
            "code_verifier": ("a" * 42) + "$",
        },
    )
    assert bad_chars.status_code == 422

    # 4. /oauth/callback with provider=google also rejects missing code_verifier
    cb_missing = client.post(
        "/api/v1/auth/oauth/callback",
        json={
            "provider": "google",
            "code": "4/code-cb-no-pkce",
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
        },
    )
    assert cb_missing.status_code == 400
    assert post_mock.call_count == 0


def test_google_oauth_reads_credentials_from_dotenv_via_settings(client: TestClient, monkeypatch, tmp_path):
    """Pydantic Settings loads unprefixed GOOGLE_* variables from .env without requiring manual os.environ exports."""
    for var in (
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET",
        "GOOGLE_ALLOWED_REDIRECT_URIS",
        "MML_GOOGLE_CLIENT_ID",
        "MML_GOOGLE_CLIENT_SECRET",
        "MML_GOOGLE_ALLOWED_REDIRECT_URIS",
    ):
        monkeypatch.delenv(var, raising=False)

    env_file = tmp_path / ".env"
    env_file.write_text(
        "GOOGLE_CLIENT_ID=dotenv-client-id-789\n"
        "GOOGLE_CLIENT_SECRET=dotenv-client-secret-abc\n"
        "GOOGLE_ALLOWED_REDIRECT_URIS=https://dotenv.example.org/oauth/callback,https://second.example.org/oauth/callback\n",
        encoding="utf-8",
    )
    loaded_settings = Settings(_env_file=env_file)
    monkeypatch.setattr(auth_routes, "settings", loaded_settings)

    assert auth_routes.is_google_oauth_configured() is True
    assert auth_routes.get_google_client_id() == "dotenv-client-id-789"
    assert auth_routes.get_google_client_secret() == "dotenv-client-secret-abc"
    allowed = auth_routes.get_allowed_google_redirect_uris()
    assert "https://dotenv.example.org/oauth/callback" in allowed
    assert "https://second.example.org/oauth/callback" in allowed

    providers = client.get("/api/v1/auth/oauth/providers").json()
    google = next(p for p in providers if p["provider_id"] == "google")
    assert google["enabled"] is True
    assert google["client_id"] == "dotenv-client-id-789"
