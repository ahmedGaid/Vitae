"""Synthetic fixtures so tests never depend on the user's real files.

Builds minimal-but-valid .docx / .xlsx (zip+xml) and a tiny uncompressed PDF,
plus a small folder tree for scan tests.
"""

from __future__ import annotations

import zipfile
from pathlib import Path


def build_docx(path: Path, text: str = "Quarterly Migration Report") -> Path:
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("word/document.xml",
                   f"<w:document><w:body><w:p><w:r><w:t>{text}</w:t></w:r>"
                   f"</w:p></w:body></w:document>")
    return path


def build_xlsx(path: Path, strings=("Asset Group", "Serial Number"),
               sheet="MigrationData") -> Path:
    shared = "".join(f"<si><t>{s}</t></si>" for s in strings)
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("xl/workbook.xml",
                   f'<workbook><sheets><sheet name="{sheet}"/></sheets></workbook>')
        z.writestr("xl/sharedStrings.xml", f"<sst>{shared}</sst>")
    return path


def build_pdf(path: Path, text: str = "Landed Cost Training Guide") -> Path:
    # Minimal PDF with one UNCOMPRESSED content stream; extractor falls back to
    # raw bytes when zlib.decompress fails, then reads (..)Tj.
    content = f"BT ({text}) Tj ET".encode("latin-1")
    body = (b"%PDF-1.4\n"
            b"1 0 obj<</Type/Catalog>>endobj\n"
            b"2 0 obj<</Length " + str(len(content)).encode() + b">>\n"
            b"stream\n" + content + b"\nendstream\nendobj\n"
            b"%%EOF")
    path.write_bytes(body)
    return path


def make_tree(root: Path) -> Path:
    """A small project tree: 2 workstreams + an ignored dir + a sensitive file."""
    (root / "ProjA" / "Reports").mkdir(parents=True, exist_ok=True)
    (root / "ProjA" / "Scripts").mkdir(parents=True, exist_ok=True)
    (root / "ProjA" / "node_modules").mkdir(parents=True, exist_ok=True)
    (root / "ProjA" / "Reports" / "summary.md").write_text("# Summary\nWork done.")
    (root / "ProjA" / "Reports" / "data.sql").write_text("select * from assets;")
    (root / "ProjA" / "Scripts" / "load.py").write_text("print('load')")
    (root / "ProjA" / "node_modules" / "junk.js").write_text("//noise")
    (root / "ProjA" / ".env").write_text("DB_PASSWORD=secret123")
    return root
