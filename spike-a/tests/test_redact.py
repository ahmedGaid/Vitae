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


if __name__ == "__main__":
    unittest.main()
