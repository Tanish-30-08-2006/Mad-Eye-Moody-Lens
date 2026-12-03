"""E4. SSRF-safe download of public media for ``POST /analyze/url`` (docs/features/05-platform.md).

The server fetching a user-supplied URL is the classic server-side request forgery
setup: without care, a "link" could make it read ``http://localhost:6379`` (Redis), a
cloud metadata address or any machine on the laptop's network. Every rule below closes
one of those doors:

* **HTTPS only**, on ``MML_URL_ALLOWED_PORTS`` (443): no plain-text hops and no port scans.
* **No credentials in the URL** (``user:pass@host``), and no cookies or auth headers sent.
* **Public addresses only.** The host is resolved once; *every* address it resolves to must
  be globally routable (``ipaddress.is_global``, and not multicast). Loopback, private
  ranges, link-local (cloud metadata at 169.254.169.254), CGNAT, IPv4-mapped IPv6 tricks and
  reserved ranges are all refused.
* **Pinned connection.** The socket connects to the address that was checked, not to a
  second DNS answer, so a rebinding DNS server can't swap in 127.0.0.1 after the check. TLS
  still verifies the certificate for the host name (SNI + hostname check).
* **Redirects** are followed by hand, at most ``MML_URL_MAX_REDIRECTS``, and each hop is
  checked again from scratch.
* **Bounded.** Connect timeout, per-read timeout, an overall deadline, and a streamed size
  cap (413 the moment it is passed; ``Content-Length`` is only a hint).
* **Nothing kept.** The URL is never logged, stored or put in a trace; error messages
  don't echo it. The bytes go to a temp file that then follows the upload lifecycle.

Pure standard library (``http.client`` + ``ssl``), so the API process stays light.
"""

from __future__ import annotations

import hashlib
import http.client
import ipaddress
import os
import socket
import ssl
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any
from urllib.parse import urljoin, urlsplit

from app.core.config import settings
from app.core.errors import AnalysisError, FileTooLarge

CHUNK = 1024 * 1024
REDIRECTS = {301, 302, 303, 307, 308}
USER_AGENT = "MadEyeMoodyLens/1 (coursework media check)"

Resolver = Callable[[str, int], list[str]]


class LinkRefused(AnalysisError):
    """A link this server won't fetch. Plain language; never echoes the URL."""

    def __init__(self, message: str, status: int = 422) -> None:
        super().__init__(message, status)


class LinkFailed(AnalysisError):
    """The other server didn't hand over a file (502: the problem is upstream)."""

    def __init__(
        self, message: str = "The link couldn't be downloaded. Check that it opens the file directly."
    ) -> None:
        super().__init__(message, 502)


@dataclass(frozen=True)
class Target:
    host: str
    port: int
    path: str  # path + query, as sent in the request line


@dataclass(frozen=True)
class Download:
    path: str
    size: int
    sha256: str


# ------------------------------------------------------------------ checks
def parse(url: str) -> Target:
    """Scheme, credentials, host and port rules; DNS is checked separately."""
    if len(url) > 2048:
        raise LinkRefused("That link is too long.")
    try:
        parts = urlsplit(url.strip())
        port = parts.port
    except ValueError as exc:
        raise LinkRefused("That doesn't look like a web link.") from exc
    if parts.scheme.lower() != "https":
        raise LinkRefused("Only https:// links can be analysed.")
    if parts.username is not None or parts.password is not None:
        raise LinkRefused("Links with a user name or password can't be analysed.")
    host = (parts.hostname or "").rstrip(".")
    if not host:
        raise LinkRefused("That doesn't look like a web link.")
    port = port or 443
    if port not in settings.url_allowed_ports:
        raise LinkRefused("Links to that port can't be analysed. Use a normal https:// link.")
    path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
    return Target(host=host, port=port, path=path)


def is_public(address: str) -> bool:
    """Globally routable unicast only. IPv4-mapped IPv6 (::ffff:127.0.0.1) is judged as IPv4."""
    try:
        ip = ipaddress.ip_address(address.split("%", 1)[0])
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return ip.is_global and not ip.is_multicast


def system_resolver(host: str, port: int) -> list[str]:
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError) as exc:
        raise LinkRefused("That web address doesn't exist.") from exc
    return list(dict.fromkeys(str(info[4][0]) for info in infos))


def pinned_address(target: Target, resolver: Resolver) -> str:
    """The address to connect to: refused unless EVERY address of the host is public."""
    addresses = resolver(target.host, target.port)
    if not addresses:
        raise LinkRefused("That web address doesn't exist.")
    if not all(is_public(a) for a in addresses):
        # A name with one private answer could be a rebinding setup: refuse the whole name.
        raise LinkRefused("That link points to a private or local network, which this server won't open.", 403)
    return addresses[0]


# -------------------------------------------------------------- connection
class PinnedHTTPSConnection(http.client.HTTPSConnection):
    """HTTPS to a fixed IP while TLS verifies the certificate for ``host`` (SNI + hostname)."""

    def __init__(self, host: str, address: str, port: int, timeout: float, context: ssl.SSLContext) -> None:
        super().__init__(host, port, timeout=timeout, context=context)
        self._address = address
        self._tls = context

    def connect(self) -> None:
        sock = socket.create_connection((self._address, self.port), self.timeout)
        self.sock = self._tls.wrap_socket(sock, server_hostname=self.host)


Connector = Callable[[Target, str, float], Any]  # -> object with request() / getresponse() / close()


def https_connector(target: Target, address: str, timeout: float) -> PinnedHTTPSConnection:
    return PinnedHTTPSConnection(target.host, address, target.port, timeout, ssl.create_default_context())


# ---------------------------------------------------------------- download
def fetch(
    url: str,
    max_bytes: int,
    *,
    resolver: Resolver = system_resolver,
    connector: Connector = https_connector,
    clock: Callable[[], float] = time.monotonic,
) -> Download:
    """Download ``url`` to a temp file under every rule above; the caller validates the bytes."""
    deadline = clock() + settings.url_timeout_s
    current = url
    for _hop in range(settings.url_max_redirects + 1):
        target = parse(current)
        address = pinned_address(target, resolver)
        conn = None
        try:
            # Inside the try: a refused or timed-out connect is the other server's problem (502),
            # and its exception text (which may hold the URL) must not escape.
            conn = connector(target, address, settings.url_connect_timeout_s)
            response = _get(conn, target)
            if response.status in REDIRECTS:
                location = response.getheader("Location")
                if not location:
                    raise LinkFailed()
                current = urljoin(current, location)
                continue
            if response.status != 200:
                raise LinkFailed(f"The link answered with an error (HTTP {response.status}), not a file.")
            return _save(response, max_bytes, deadline, clock)
        except (OSError, http.client.HTTPException) as exc:
            # ssl.SSLError, timeouts and refused connections are OSErrors; never echo details.
            raise LinkFailed() from exc
        finally:
            if conn is not None:
                conn.close()
    raise LinkRefused("The link redirects too many times.")


# ---------------------------------------------------------------- E2 delivery
RESPONSE_READ_CAP = 64 * 1024  # a webhook receiver's reply is read (to free the socket) and discarded


def post(
    url: str,
    body: bytes,
    headers: dict[str, str],
    *,
    timeout: float,
    resolver: Resolver | None = None,
    connector: Connector | None = None,
) -> int:
    """E2: POST ``body`` to a client's webhook under the same rules as ``fetch``; returns the status.

    Differences from a download, each deliberate:
    * **No redirects.** A 3xx is a failed delivery: following it would let a receiver bounce
      the signed payload (and our connection) to an address nobody checked at submit time.
    * **One timeout** for connect and the reply (``MML_WEBHOOK_TIMEOUT_S``, 5 s): a slow receiver
      must not hold a maintenance worker.
    * The receiver's reply is never parsed or stored; at most 64 KB is read, then dropped.
    DNS is resolved and checked again here, at delivery, not only when the job was submitted.
    """
    target = parse(url)
    address = pinned_address(target, resolver or system_resolver)
    conn = None
    try:
        conn = (connector or https_connector)(target, address, timeout)
        conn.request(
            "POST",
            target.path,
            body=body,
            headers={"User-Agent": USER_AGENT, "Content-Type": "application/json", **headers},
        )
        response = conn.getresponse()
        response.read(RESPONSE_READ_CAP)
        status = int(response.status)
    except (OSError, http.client.HTTPException) as exc:
        raise LinkFailed("The webhook receiver could not be reached.") from exc
    finally:
        if conn is not None:
            conn.close()
    if not 200 <= status < 300:
        raise LinkFailed(f"The webhook receiver answered HTTP {status}.")
    return status


def _get(conn: Any, target: Target) -> Any:
    conn.request(
        "GET",
        target.path,
        headers={  # http.client adds Host from the connection's host name
            "User-Agent": USER_AGENT,
            "Accept": "image/*, audio/*, video/*;q=0.9, */*;q=0.5",
            "Accept-Encoding": "identity",  # the bytes are sniffed: no transfer compression
        },
    )
    return conn.getresponse()


def _save(response: Any, max_bytes: int, deadline: float, clock: Callable[[], float]) -> Download:
    max_mb = max_bytes // CHUNK
    declared = response.getheader("Content-Length")
    if declared and declared.isdigit() and int(declared) > max_bytes:
        raise FileTooLarge(max_mb)
    os.makedirs(settings.tmp_dir, exist_ok=True)
    path = os.path.join(settings.tmp_dir, uuid.uuid4().hex)
    digest, size = hashlib.sha256(), 0
    try:
        with open(path, "wb") as out:
            while chunk := response.read(CHUNK):
                size += len(chunk)
                if size > max_bytes:
                    raise FileTooLarge(max_mb)
                if clock() > deadline:
                    raise LinkFailed("The download took too long. Try a smaller file.")
                digest.update(chunk)
                out.write(chunk)
    except BaseException:
        if os.path.exists(path):
            os.remove(path)
        raise
    return Download(path=path, size=size, sha256=digest.hexdigest())
