import unittest

from spike_a.redact import is_sensitive_file, redact


class TestRedact(unittest.TestCase):
    def test_catches_common_secrets(self):
        text = (
            "key=AKIAIOSFODNN7EXAMPLE\n"
            "contact me at jane.doe@acme.com\n"
            "DB_PASSWORD=hunter2\n"
            "url=postgres://user:pw@db.internal:5432/app\n"
            "token=ghp_abcdefghijklmnopqrstuvwxyz0123456789\n"
        )
        r = redact(text)
        self.assertIn("aws_access_key", r.findings)
        self.assertIn("email", r.findings)
        self.assertIn("env_secret", r.findings)
        self.assertIn("connection_string", r.findings)
        self.assertIn("github_token", r.findings)
        self.assertGreaterEqual(r.total, 5)
        self.assertNotIn("AKIAIOSFODNN7EXAMPLE", r.text)
        self.assertNotIn("hunter2", r.text)
        self.assertNotIn("jane.doe@acme.com", r.text)

    def test_clean_text_untouched(self):
        r = redact("Worked on the EAM data migration for asset groups.")
        self.assertEqual(r.total, 0)
        self.assertIn("EAM data migration", r.text)

    def test_sensitive_files(self):
        self.assertTrue(is_sensitive_file(".env", ""))
        self.assertTrue(is_sensitive_file("server.pem", ".pem"))
        self.assertFalse(is_sensitive_file("report.md", ".md"))

    def test_sensitive_files_substring(self):
        # Real leak: exact-name matching missed these credential-bearing files.
        self.assertTrue(is_sensitive_file("db_credentials.json", ".json"))
        self.assertTrue(is_sensitive_file("prod.secrets.yaml", ".yaml"))
        self.assertTrue(is_sensitive_file("app.env.bak", ".bak"))
        self.assertFalse(is_sensitive_file("environment_setup.md", ".md"))

    def test_redacts_base64_encoded_credentials(self):
        # The exact shape that leaked: JSON creds with base64-encoded values.
        # Primary defence is file-level withholding (db_credentials.json is in
        # test_sensitive_files_substring); this covers the redact() net for the
        # same shape embedded in a non-credential file — password (any length,
        # via the secret key) and a long base64 blob (host) must both go.
        text = (
            '"host": "MTcyLjE3Mi4zMS45MS4xOQ==",\n'
            '"password": "YXBwc2A=",\n'
        )
        r = redact(text)
        self.assertNotIn("YXBwc2A=", r.text)                 # secret_kv
        self.assertNotIn("MTcyLjE3Mi4zMS45MS4xOQ==", r.text)  # base64_blob
        self.assertGreater(r.total, 0)

    def test_env_secret_still_classified(self):
        # secret_kv must not steal env_secret's classification of UPPER=val.
        r = redact("DB_PASSWORD=hunter2\n")
        self.assertIn("env_secret", r.findings)
        self.assertNotIn("hunter2", r.text)


if __name__ == "__main__":
    unittest.main()
