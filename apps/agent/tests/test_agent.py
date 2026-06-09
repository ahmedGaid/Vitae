import sys
import tempfile
import unittest
from pathlib import Path

# Make the package importable when run from apps/agent.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from vitae_agent.scanner import SNIPPET_CAP, scan_root, read_snippet  # noqa: E402
from vitae_agent.redact import redact  # noqa: E402


def make_tree(root: Path):
    (root / "proj").mkdir(parents=True)
    (root / "proj" / "report.sql").write_text(
        "SELECT * FROM customers; -- big query\n" * 50, encoding="utf-8")
    (root / "proj" / "notes.md").write_text("# Plan\nMigrate EAM data.\n", encoding="utf-8")
    (root / "proj" / ".env").write_text("DB_PASSWORD=supersecret123\n", encoding="utf-8")
    (root / "proj" / "creds.txt").write_text(
        "host=db connection postgres://u:p@host/db AKIAIOSFODNN7EXAMPLE\n", encoding="utf-8")
    # Real leak shape: a credentials JSON whose values are base64-encoded.
    (root / "proj" / "db_credentials.json").write_text(
        '{"host": "MTcyLjE3Mi4zMS45MS4xOQ==", "password": "YXBwc2A="}\n',
        encoding="utf-8")


class TestScanner(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        make_tree(self.tmp)

    def test_signals_have_capped_snippets_and_no_raw_keys(self):
        signals, _ = scan_root(str(self.tmp), "Company")
        self.assertTrue(signals)
        forbidden = {"content", "body", "raw", "full", "bytes"}
        for s in signals:
            self.assertIn(s["kind"], ("file_touch", "git_commit"))
            self.assertLessEqual(len(s["payload"].get("snippet", "")), SNIPPET_CAP)
            self.assertEqual(forbidden & set(s["payload"].keys()), set())

    def test_sensitive_file_content_withheld(self):
        snippet, red = read_snippet(self.tmp / "proj" / ".env", ".env", ".env")
        self.assertIn("withheld", snippet)
        self.assertNotIn("supersecret", snippet)

    def test_secrets_redacted_in_snippet(self):
        snippet, red = read_snippet(self.tmp / "proj" / "creds.txt", ".txt", "creds.txt")
        self.assertGreater(red, 0)
        self.assertNotIn("AKIAIOSFODNN7EXAMPLE", snippet)
        self.assertNotIn("postgres://u:p@host", snippet)
        self.assertIn("[REDACTED:", snippet)

    def test_credentials_file_withheld_by_substring(self):
        # Exact-name matching missed this; substring match must catch it so the
        # base64 DB creds inside never enter a payload.
        snippet, _ = read_snippet(
            self.tmp / "proj" / "db_credentials.json", ".json", "db_credentials.json")
        self.assertIn("withheld", snippet)
        self.assertNotIn("YXBwc2A=", snippet)
        self.assertNotIn("MTcyLjE3Mi4zMS45MS4xOQ==", snippet)

    def test_redact_net_catches_base64_secrets(self):
        # Defence-in-depth for the same shape embedded in a non-credential file.
        r = redact('"host": "MTcyLjE3Mi4zMS45MS4xOQ==", "password": "YXBwc2A="')
        self.assertNotIn("YXBwc2A=", r.text)                 # secret_kv
        self.assertNotIn("MTcyLjE3Mi4zMS45MS4xOQ==", r.text)  # base64_blob
        self.assertGreater(r.total, 0)

    def test_dedupe_key_stable_and_unique(self):
        a, _ = scan_root(str(self.tmp), "Company")
        b, _ = scan_root(str(self.tmp), "Company")
        akeys = sorted(s["dedupe_key"] for s in a)
        bkeys = sorted(s["dedupe_key"] for s in b)
        self.assertEqual(akeys, bkeys)            # stable across re-scan (idempotent)
        self.assertEqual(len(akeys), len(set(akeys)))  # unique within a scan

    def test_dedupe_changes_when_file_changes(self):
        before = {s["payload"].get("rel_path"): s["dedupe_key"]
                  for s in scan_root(str(self.tmp), "Company")[0]
                  if s["kind"] == "file_touch"}
        (self.tmp / "proj" / "notes.md").write_text("# Plan\nNew content here.\n" * 3,
                                                     encoding="utf-8")
        after = {s["payload"].get("rel_path"): s["dedupe_key"]
                 for s in scan_root(str(self.tmp), "Company")[0]
                 if s["kind"] == "file_touch"}
        self.assertNotEqual(before["proj/notes.md"], after["proj/notes.md"])


if __name__ == "__main__":
    unittest.main()
