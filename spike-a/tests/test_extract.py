import tempfile
import unittest
from pathlib import Path

from spike_a.extract import extract_text
from tests import fixtures


class TestExtract(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def test_docx(self):
        p = fixtures.build_docx(self.tmp / "guide.docx", "Costing Training Guide")
        self.assertIn("Costing Training Guide", extract_text(p, ".docx"))

    def test_xlsx(self):
        p = fixtures.build_xlsx(self.tmp / "tracker.xlsx",
                                strings=("Asset Group", "Serial Number"))
        out = extract_text(p, ".xlsx")
        self.assertIn("Asset Group", out)
        self.assertIn("Serial Number", out)
        self.assertIn("MigrationData", out)  # sheet name

    def test_pdf(self):
        p = fixtures.build_pdf(self.tmp / "doc.pdf", "Landed Cost Guide")
        self.assertIn("Landed Cost Guide", extract_text(p, ".pdf"))

    def test_unknown_ext_returns_none(self):
        p = self.tmp / "x.bin"
        p.write_bytes(b"\x00\x01")
        self.assertIsNone(extract_text(p, ".bin"))

    def test_corrupt_docx_returns_none(self):
        p = self.tmp / "bad.docx"
        p.write_bytes(b"not a zip")
        self.assertIsNone(extract_text(p, ".docx"))


if __name__ == "__main__":
    unittest.main()
