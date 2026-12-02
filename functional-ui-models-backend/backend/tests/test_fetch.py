"""E4: the SSRF-safe fetcher (app/core/fetch.py), with a scripted resolver and connections.

Each test closes one door: scheme, credentials, port, private and tricky addresses, DNS
answers that mix public and private, redirects into the network, size and time limits,
and error messages that never echo the URL.
"""

from __future__ import annotations

import io
import os
import socket
import ssl

import pytest

from app.core import fetch
from app.core.config import settings
from app.core.errors import FileTooLarge

SECRET_URL = "https://media.example.com/private/token-abc123/photo.png?sig=s3cr3t"
PUBLIC = "93.184.216.34"


class FakeResponse:
    def __init__(self, status: int = 200, body: bytes = b"data", headers: dict[str, str] | None = None) -> None:
        self.status = status
        self._body = io.BytesIO(body)
        self._headers = {k.lower(): v for k, v in (headers or {}).items()}

    def getheader(self, name: str) -> str | None:
        return self._headers.get(name.lower())

    def read(self, n: int = -1) -> bytes:
        return self._body.read(n)


class FakeServer:
    """Answers by host; records where each connection went and what it sent."""

    def __init__(self, answers: dict[str, FakeResponse], dns: dict[str, list[str]] | None = None) -> None:
        self.answers = answers
        self.dns = dns or {host: [PUBLIC] for host in answers}
        self.connections: list[tuple[str, str]] = []
        self.requests: list[tuple[str, dict[str, str]]] = []
        self.closed = 0

    def resolve(self, host: str, port: int) -> list[str]:
        return self.dns.get(host, [])

    def connect(self, target: fetch.Target, address: str, timeout: float):  # noqa: ANN201
        self.connections.append((target.host, address))
        server = self

        class Conn:
            def request(self, method: str, path: str, headers: dict[str, str]) -> None:
                server.requests.append((path, headers))

            def getresponse(self) -> FakeResponse:
                return server.answers[target.host]

            def close(self) -> None:
                server.closed += 1

        return Conn()

    def get(self, url: str, max_bytes: int = 10_000, **kw):  # noqa: ANN003, ANN201
        return fetch.fetch(url, max_bytes, resolver=self.resolve, connector=self.connect, **kw)


@pytest.fixture(autouse=True)
def tmp(tmp_path, monkeypatch):
    downloads = tmp_path / "downloads"
    downloads.mkdir()
    monkeypatch.setattr(settings, "tmp_dir", str(downloads))
    return downloads


# ------------------------------------------------------------------- parse
@pytest.mark.parametrize(
    ("url", "message"),
    [
        ("http://example.com/a.png", "Only https://"),
        ("ftp://example.com/a.png", "Only https://"),
        ("file:///etc/passwd", "Only https://"),
        ("https://user:pass@example.com/a.png", "user name or password"),
        ("https://example.com:6379/", "that port"),
        ("https://example.com:8443/a.png", "that port"),
        ("https:///a.png", "doesn't look like a web link"),
        ("https://example.com:99999/", "doesn't look like a web link"),
        ("https://example.com/" + "a" * 2100, "too long"),
    ],
)
def test_links_refused_before_any_lookup(url, message):
    with pytest.raises(fetch.LinkRefused, match=message) as exc:
        fetch.parse(url)
    assert exc.value.status_code == 422


def test_parse_keeps_path_and_query():
    t = fetch.parse("https://Example.com./a/b.png?x=1")
    assert (t.host, t.port, t.path) == ("example.com", 443, "/a/b.png?x=1")  # host names are case-insensitive


@pytest.mark.parametrize(
    ("address", "public"),
    [
        ("8.8.8.8", True),
        ("93.184.216.34", True),
        ("2606:4700:4700::1111", True),
        ("127.0.0.1", False),
        ("10.0.0.7", False),
        ("172.16.0.1", False),
        ("192.168.1.1", False),
        ("169.254.169.254", False),  # cloud metadata
        ("100.64.0.1", False),  # carrier-grade NAT
        ("0.0.0.0", False),
        ("224.0.0.1", False),
        ("255.255.255.255", False),
        ("::1", False),
        ("fe80::1%en0", False),
        ("fc00::1", False),
        ("::ffff:127.0.0.1", False),  # IPv4-mapped loopback
        ("::ffff:10.0.0.1", False),
        ("not-an-ip", False),
    ],
)
def test_only_globally_routable_addresses_are_public(address, public):
    assert fetch.is_public(address) is public


# ---------------------------------------------------------------- download
def test_downloads_a_public_file_through_the_checked_address(tmp):
    server = FakeServer({"media.example.com": FakeResponse(body=b"\x89PNG-bytes")})
    dl = server.get(SECRET_URL)
    assert open(dl.path, "rb").read() == b"\x89PNG-bytes" and dl.size == 10 and len(dl.sha256) == 64
    assert server.connections == [("media.example.com", PUBLIC)]  # pinned to the resolved address
    path, headers = server.requests[0]
    assert path == "/private/token-abc123/photo.png?sig=s3cr3t"
    assert headers["Accept-Encoding"] == "identity" and "Cookie" not in headers and "Authorization" not in headers


@pytest.mark.parametrize(
    "answers",
    [
        ["10.0.0.5"],
        ["127.0.0.1"],
        [PUBLIC, "192.168.0.10"],  # a rebinding-style mix: one private answer refuses the name
        ["169.254.169.254"],
    ],
)
def test_names_resolving_to_private_addresses_are_refused(answers):
    server = FakeServer({"media.example.com": FakeResponse()}, dns={"media.example.com": answers})
    with pytest.raises(fetch.LinkRefused, match="private or local network") as exc:
        server.get(SECRET_URL)
    assert exc.value.status_code == 403 and server.connections == []


def test_unknown_names_are_refused():
    with pytest.raises(fetch.LinkRefused, match="doesn't exist"):
        FakeServer({}).get("https://nowhere.invalid/a.png")


def test_redirects_are_followed_and_each_hop_is_checked_again():
    server = FakeServer(
        {
            "short.example": FakeResponse(302, headers={"Location": "https://cdn.example/a.png"}),
            "cdn.example": FakeResponse(body=b"ok"),
        }
    )
    assert open(server.get("https://short.example/x").path, "rb").read() == b"ok"
    assert [h for h, _ in server.connections] == ["short.example", "cdn.example"]
    assert server.closed == 2


@pytest.mark.parametrize(
    ("location", "dns", "message"),
    [
        ("https://internal.example/admin", {"internal.example": ["10.1.2.3"]}, "private or local network"),
        ("http://cdn.example/a.png", {}, "Only https://"),
        ("https://cdn.example:6379/", {}, "that port"),
    ],
)
def test_redirects_into_the_network_are_refused(location, dns, message):
    server = FakeServer(
        {"short.example": FakeResponse(301, headers={"Location": location})},
        dns={"short.example": [PUBLIC], **dns},
    )
    with pytest.raises(fetch.LinkRefused, match=message):
        server.get("https://short.example/x")


def test_redirect_loops_stop(monkeypatch):
    monkeypatch.setattr(settings, "url_max_redirects", 2)
    server = FakeServer({"loop.example": FakeResponse(302, headers={"Location": "/again"})})
    with pytest.raises(fetch.LinkRefused, match="redirects too many times"):
        server.get("https://loop.example/start")
    assert len(server.connections) == 3


def test_declared_size_over_the_cap_is_refused_before_reading(tmp):
    server = FakeServer({"media.example.com": FakeResponse(body=b"x" * 10, headers={"Content-Length": "5000000"})})
    with pytest.raises(FileTooLarge):
        server.get(SECRET_URL, max_bytes=1024 * 1024)
    assert os.listdir(tmp) == []


def test_streamed_size_over_the_cap_is_refused_and_cleaned_up(tmp):
    server = FakeServer({"media.example.com": FakeResponse(body=b"x" * 3_000_000)})  # no Content-Length
    with pytest.raises(FileTooLarge):
        server.get(SECRET_URL, max_bytes=2 * 1024 * 1024)
    assert os.listdir(tmp) == []


def test_the_overall_deadline_stops_slow_downloads(tmp, monkeypatch):
    monkeypatch.setattr(settings, "url_timeout_s", 1.0)
    ticks = iter([0.0, 5.0, 10.0, 15.0])
    server = FakeServer({"media.example.com": FakeResponse(body=b"x" * 2_500_000)})
    with pytest.raises(fetch.LinkFailed, match="took too long"):
        server.get(SECRET_URL, max_bytes=10 * 1024 * 1024, clock=lambda: next(ticks))
    assert os.listdir(tmp) == []


def test_http_errors_and_connection_failures_never_echo_the_url():
    server = FakeServer({"media.example.com": FakeResponse(404)})
    with pytest.raises(fetch.LinkFailed, match="HTTP 404") as not_found:
        server.get(SECRET_URL)

    def broken(target, address, timeout):  # noqa: ANN001, ANN202
        raise ConnectionRefusedError(f"refused {target.host}{target.path}")

    with pytest.raises(fetch.LinkFailed) as refused:
        fetch.fetch(SECRET_URL, 1000, resolver=server.resolve, connector=broken)
    for exc in (not_found.value, refused.value):
        assert exc.status_code == 502
        assert "token-abc123" not in exc.message and "example.com" not in exc.message


def test_the_real_connection_connects_to_the_pinned_address_and_verifies_the_host_name(monkeypatch):
    seen = {}

    def create_connection(address, timeout):  # noqa: ANN001, ANN202
        seen["address"] = address
        return object()

    class Context:
        # Python 3.11's HTTPSConnection reads both; 3.12 dropped that.
        verify_mode = ssl.CERT_REQUIRED
        check_hostname = True

        def wrap_socket(self, sock, server_hostname):  # noqa: ANN001, ANN202
            seen["sni"] = server_hostname
            return sock

    monkeypatch.setattr(socket, "create_connection", create_connection)
    conn = fetch.PinnedHTTPSConnection("media.example.com", PUBLIC, 443, 5.0, Context())  # type: ignore[arg-type]
    conn.connect()
    assert seen == {"address": (PUBLIC, 443), "sni": "media.example.com"}
