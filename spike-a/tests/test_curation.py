import json
import tempfile
import unittest
from pathlib import Path

from spike_a import curation


class TestCuration(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.path = str(self.tmp / "curation.json")

    def test_load_missing_is_empty(self):
        st = curation.load(self.path)
        self.assertEqual(st, {"overrides": {}, "manual": []})

    def test_legacy_flat_load(self):
        Path(self.path).write_text(json.dumps({"P::a": {"name": "X"}}))
        st = curation.load(self.path)
        self.assertEqual(st["overrides"], {"P::a": {"name": "X"}})
        self.assertEqual(st["manual"], [])

    def test_patch_set_and_clear(self):
        st = curation.load(self.path)
        curation.patch(st, "P::a", {"name": "Renamed", "status": "confirmed"})
        self.assertEqual(st["overrides"]["P::a"]["name"], "Renamed")
        curation.patch(st, "P::a", {"name": "", "status": ""})  # clear both
        self.assertNotIn("P::a", st["overrides"])

    def test_save_roundtrip(self):
        st = curation.load(self.path)
        curation.patch(st, "P::a", {"category": "Freelance"})
        curation.save(self.path, st)
        st2 = curation.load(self.path)
        self.assertEqual(st2["overrides"]["P::a"]["category"], "Freelance")

    def test_add_and_remove_manual(self):
        st = curation.load(self.path)
        pid1 = curation.add_manual(st, {"name": "Gig One", "category": "Freelance",
                                        "skills": "Oracle, PL/SQL"})
        pid2 = curation.add_manual(st, {"name": "Gig One"})  # same name -> unique pid
        self.assertNotEqual(pid1, pid2)
        self.assertEqual(len(st["manual"]), 2)
        self.assertEqual(st["manual"][0]["skills"], ["Oracle", "PL/SQL"])
        curation.remove(st, pid1)
        self.assertEqual({m["pid"] for m in st["manual"]}, {pid2})

    def test_apply_overrides_and_hidden(self):
        projects = [
            {"pid": "P::a", "name": "Orig", "description": "d", "category": "Company"},
            {"pid": "P::b", "name": "Keep", "category": "Company"},
        ]
        st = {"overrides": {"P::a": {"name": "New", "status": "hidden"},
                            "P::b": {"status": "confirmed"}}, "manual": []}
        visible, hidden = curation.apply(projects, st)
        self.assertEqual([p["pid"] for p in visible], ["P::b"])
        self.assertEqual([p["pid"] for p in hidden], ["P::a"])
        self.assertEqual(hidden[0]["name"], "New")
        self.assertEqual(visible[0]["status"], "confirmed")


if __name__ == "__main__":
    unittest.main()
