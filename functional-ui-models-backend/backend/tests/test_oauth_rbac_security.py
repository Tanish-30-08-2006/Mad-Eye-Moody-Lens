"""Regression and security tests for authoritative RBAC, live JWT validation, and Google OAuth."""

from __future__ import annotations

import logging
import socket
import time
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
from app.core.config import settings
from app.services.users import (
    create_user,
    delete_user_by_email,
    set_user_active_status,
    update_user_role,
    upsert_role_provisioning,
)
from scripts import provision_user

UTC = timezone.utc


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
            "code_verifier": "pkce-verifier-value-001",
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["user"]["email"] == "citizen@gmail.com"
    assert data["user"]["role"] == "public"
    assert data["user"]["role_status"] == "active"
    assert data["user"]["subscription_tier"] == "community"
    assert captured["data"]["redirect_uri"] == "https://mad-eye-moody-lens.vercel.app/oauth/callback"
    assert captured["data"]["code_verifier"] == "pkce-verifier-value-001"


def test_google_oauth_journalist_without_approval_stays_pending_public(client: TestClient, monkeypatch, google_rsa_keys):
    """Selecting Journalist in UI must NOT immediately grant journalist permissions without approval."""
    _mock_google_exchange(monkeypatch, google_rsa_keys, email="freelancer@press.org", hd="press.org")

    res = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/google-code-journo-1",
            "redirect_uri": "http://localhost:5173/oauth/callback",
            "role": "journalist",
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
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {acc}"}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": ref}).status_code == 401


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
    assert auth_routes.is_google_oauth_configured() is False

    unconfigured = client.post(
        "/api/v1/auth/oauth/google",
        json={
            "code": "4/real-code-without-config",
            "redirect_uri": "https://mad-eye-moody-lens.vercel.app/oauth/callback",
            "role": "public",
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
