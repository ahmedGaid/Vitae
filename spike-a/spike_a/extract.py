"""Stdlib-only text extraction from Office files.

Consultant work lives in .xlsx/.docx, not code — so snippets must read inside
them. Both formats are ZIP archives of XML, so we can pull text with zipfile +
regex, no third-party deps.

    .docx  -> word/document.xml         -> <w:t> runs
    .xlsx  -> xl/sharedStrings.xml       -> <t> strings  (+ sheet names)

PDF is intentionally NOT handled (no stdlib parser) — flagged for a real lib later.
"""

from __future__ import annotations

import html
import re
import zipfile
import zlib
from pathlib import Path

OFFICE_EXTS = {".docx", ".xlsx", ".pdf"}
_MAX_CHARS = 4000  # read this much raw; caller caps the snippet further

_TAG = re.compile(r"<[^>]+>")
_WT = re.compile(r"<w:t[^>]*>(.*?)</w:t>", re.DOTALL)
_T = re.compile(r"<t[^>]*>(.*?)</t>", re.DOTALL)
_SHEET = re.compile(r'<sheet[^>]*name="([^"]+)"')


def _clean(text: str) -> str:
    text = html.unescape(_TAG.sub(" ", text))
    return re.sub(r"\s+", " ", text).strip()


def extract_docx(path: Path) -> str:
    with zipfile.ZipFile(path) as z:
        xml = z.read("word/document.xml").decode("utf-8", "ignore")
    runs = _WT.findall(xml)
    return _clean(" ".join(runs))[:_MAX_CHARS]


def extract_xlsx(path: Path) -> str:
    parts: list[str] = []
    with zipfile.ZipFile(path) as z:
        names = set(z.namelist())
        if "xl/workbook.xml" in names:
            wb = z.read("xl/workbook.xml").decode("utf-8", "ignore")
            sheets = _SHEET.findall(wb)
            if sheets:
                parts.append("Sheets: " + ", ".join(sheets))
        if "xl/sharedStrings.xml" in names:
            ss = z.read("xl/sharedStrings.xml").decode("utf-8", "ignore")
            strings = [_clean(s) for s in _T.findall(ss)]
            parts.append(" ".join(s for s in strings if s))
    return _clean(" ".join(parts))[:_MAX_CHARS]


_PDF_STR = re.compile(rb"\((?:[^()\\]|\\.)*\)")
_PDF_STREAM = re.compile(rb"stream\r?\n(.*?)\r?\nendstream", re.DOTALL)


def _pdf_unescape(s: bytes) -> str:
    s = s[1:-1]  # drop outer parens
    s = re.sub(rb"\\([nrtbf()\\])",
               lambda m: {b"n": b"\n", b"r": b"\r", b"t": b"\t", b"b": b"",
                          b"f": b"", b"(": b"(", b")": b")", b"\\": b"\\"}[m.group(1)], s)
    s = re.sub(rb"\\[0-7]{1,3}", lambda m: bytes([int(m.group(0)[1:], 8) & 0xFF]), s)
    return s.decode("latin-1", "ignore")


def extract_pdf(path: Path) -> str:
    """Best-effort stdlib PDF text: decompress FlateDecode streams, pull text
    from (..)Tj / [..]TJ operators. Works for Office-exported PDFs; may miss
    CID-font or object-stream PDFs (those need a real lib like pypdf)."""
    data = path.read_bytes()
    out: list[str] = []
    for m in _PDF_STREAM.finditer(data):
        raw = m.group(1)
        try:
            content = zlib.decompress(raw)
        except zlib.error:
            content = raw  # some content streams are not compressed
        if b"Tj" not in content and b"TJ" not in content:
            continue
        out.extend(_pdf_unescape(sm.group(0)) for sm in _PDF_STR.finditer(content))
        if sum(len(x) for x in out) > _MAX_CHARS:
            break
    return _clean(" ".join(out))[:_MAX_CHARS]


def extract_text(path: Path, ext: str) -> str | None:
    try:
        ext = ext.lower()
        if ext == ".docx":
            return extract_docx(path)
        if ext == ".xlsx":
            return extract_xlsx(path)
        if ext == ".pdf":
            return extract_pdf(path)
    except (zipfile.BadZipFile, KeyError, OSError, ValueError, zlib.error):
        return None
    return None
