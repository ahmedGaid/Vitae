"""Secret / PII pre-egress scan (CRITICAL per the eng review).

The egress guard must catch secrets *inside* a snippet, not just cap its length.
For NDA-bound consultants, a client connection string leaking to a cloud LLM is
a dealbreaker. Every snippet passes through redact() before it is stored or sent.

    ┌──────────┐   raw text   ┌─────────┐   safe text   ┌──────────┐
    │ file read│ ───────────▶ │ redact()│ ────────────▶ │ signal/   │
    └──────────┘              └─────────┘  + findings    │ LLM payload│
                                                         └──────────┘
"""

from __future__ import annotations

import re
from dataclasses import dataclass

# Filenames / extensions whose content we never snippet at all.
SENSITIVE_NAMES = {
    ".env", ".env.local", ".env.production", "id_rsa", "id_dsa",
    "credentials", "secrets", ".npmrc", ".pgpass", ".htpasswd",
}
SENSITIVE_EXTS = {".pem", ".key", ".pfx", ".p12", ".keystore", ".jks"}

# (label, pattern). Order matters: more specific first.
_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("private_key", re.compile(r"-----BEGIN[A-Z ]*PRIVATE KEY-----")),
    ("aws_access_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("connection_string", re.compile(r"\b\w+://[^\s:@/]+:[^\s:@/]+@[^\s/]+")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]+")),
    ("openai_key", re.compile(r"\bsk-[A-Za-z0-9]{20,}")),
    ("anthropic_key", re.compile(r"\bsk-ant-[A-Za-z0-9_\-]{20,}")),
    ("github_token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}")),
    ("env_secret", re.compile(
        r"(?im)^[A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|TOKEN|API[_-]?KEY|"
        r"PRIVATE[_-]?KEY|ACCESS[_-]?KEY)[A-Z0-9_]*\s*[=:]\s*\S+")),
    ("long_hex_token", re.compile(r"\b[0-9a-fA-F]{32,}\b")),
    ("email", re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")),
]


@dataclass
class RedactionResult:
    text: str
    findings: dict[str, int]  # label -> count

    @property
    def total(self) -> int:
        return sum(self.findings.values())


def is_sensitive_file(name: str, ext: str) -> bool:
    """True if we should NOT snippet this file's content at all."""
    return name.lower() in SENSITIVE_NAMES or ext.lower() in SENSITIVE_EXTS


def redact(text: str) -> RedactionResult:
    """Replace any secret/PII match with a [REDACTED:label] marker.

    Returns the cleaned text plus a count of what was found, so the caller can
    surface "redacted 3 secrets" and a reviewer can audit the egress.
    """
    findings: dict[str, int] = {}
    out = text
    for label, pattern in _PATTERNS:
        def _sub(m: re.Match[str], _label: str = label) -> str:
            findings[_label] = findings.get(_label, 0) + 1
            return f"[REDACTED:{_label}]"
        out = pattern.sub(_sub, out)
    return RedactionResult(text=out, findings=findings)
