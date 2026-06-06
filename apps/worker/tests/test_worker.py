import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from vitae_worker import worker  # noqa: E402
from vitae_worker.worker import (  # noqa: E402
    SNIPPET_CAP, assert_payload_safe, build_suggestions_for_user, to_cluster_signal,
)


def file_sig(sid, repo, cluster, name, ext=".py", snippet="x", cat="Company"):
    return {
        "id": sid, "userId": "u1", "kind": "file_touch",
        "sourcePath": f"C:/{repo}/{cluster}/{name}",
        "capturedAt": "2024-01-01T00:00:00Z",
        "payload": {"name": name, "ext": ext, "size": 10, "repo": repo,
                    "category": cat, "cluster": cluster, "rel_path": f"{cluster}/{name}",
                    "when": "2024-03-01T00:00:00Z", "snippet": snippet, "redactions": 0},
    }


class TestMapping(unittest.TestCase):
    def test_file_signal_maps_to_cluster_shape(self):
        m = to_cluster_signal(file_sig("s1", "repoA", "ProjX", "a.py"))
        self.assertEqual(m["kind"], "file")
        self.assertEqual(m["repo"], "repoA")
        self.assertEqual(m["cluster"], "ProjX")
        self.assertEqual(m["id"], "s1")
        self.assertEqual(m["ext"], ".py")

    def test_commit_signal_maps(self):
        c = to_cluster_signal({
            "id": "c1", "userId": "u1", "kind": "git_commit",
            "sourcePath": "C:/repoA", "capturedAt": "2024-01-01T00:00:00Z",
            "payload": {"repo": "repoA", "category": "Company", "commit_hash": "abc",
                        "author": "me", "message": "fix", "folders": ["ProjX"],
                        "when": "2024-02-01T00:00:00Z"},
        })
        self.assertEqual(c["kind"], "commit")
        self.assertEqual(c["folders"], ["ProjX"])

    def test_unknown_kind_dropped(self):
        self.assertIsNone(to_cluster_signal({"id": "x", "kind": "weird", "payload": {}}))


class TestEgressGuard(unittest.TestCase):
    def test_rejects_oversized_snippet(self):
        bad = {"sample_files": [{"path": "a", "ext": ".py", "snippet": "x" * (SNIPPET_CAP + 1)}]}
        with self.assertRaises(ValueError):
            assert_payload_safe(bad)

    def test_rejects_forbidden_field(self):
        with self.assertRaises(ValueError):
            assert_payload_safe({"content": "whole file", "sample_files": []})

    def test_accepts_capped_payload(self):
        ok = {"repo": "r", "sample_files": [{"path": "a", "ext": ".py", "snippet": "x" * SNIPPET_CAP}]}
        assert_payload_safe(ok)  # no raise


class TestBuildSuggestions(unittest.TestCase):
    def test_cluster_becomes_suggestion_with_evidence(self):
        sigs = [
            file_sig("s1", "repoA", "ProjX", "a.py"),
            file_sig("s2", "repoA", "ProjX", "b.sql", ext=".sql"),
            file_sig("s3", "repoA", "Lonely", "c.py"),  # singleton -> dropped
        ]
        out = build_suggestions_for_user(sigs, use_llm=False, dry_run=False, merge=True)
        self.assertEqual(len(out), 1)
        s = out[0]
        self.assertEqual(s["kind"], "project")
        self.assertIn("name", s["proposed"])
        self.assertIn("pid", s["proposed"])
        self.assertEqual(set(s["evidence"]["signal_ids"]), {"s1", "s2"})
        self.assertGreaterEqual(s["confidence"], 0.0)
        # mock skills derive from extensions
        self.assertIn("SQL", s["proposed"]["skills"])

    def test_dry_run_emits_nothing(self):
        sigs = [file_sig("s1", "r", "P", "a.py"), file_sig("s2", "r", "P", "b.py")]
        self.assertEqual(build_suggestions_for_user(sigs, False, dry_run=True, merge=True), [])


if __name__ == "__main__":
    unittest.main()
