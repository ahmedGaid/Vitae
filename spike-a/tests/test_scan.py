import tempfile
import unittest
from pathlib import Path

from spike_a import scan
from tests import fixtures


class TestScanHelpers(unittest.TestCase):
    def test_cluster_for_depth(self):
        self.assertEqual(scan._cluster_for(Path("ProjA/Reports/x.md"), 1), "ProjA")
        self.assertEqual(scan._cluster_for(Path("ProjA/Reports/x.md"), 2), "ProjA/Reports")
        self.assertEqual(scan._cluster_for(Path("loose.md"), 1), "(root)")

    def test_ignored_dir(self):
        self.assertTrue(scan._ignored_dir(".git"))
        self.assertTrue(scan._ignored_dir("node_modules"))
        self.assertTrue(scan._ignored_dir("gstack"))      # tooling
        self.assertFalse(scan._ignored_dir("Reports"))


class TestScanEndToEnd(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        fixtures.make_tree(self.tmp)

    def test_scan_counts_and_fields(self):
        sigs = scan.scan([(str(self.tmp), "Personal")], depth=1)
        files = [s for s in sigs if s["kind"] == "file"]
        paths = {s["path"].replace("\\", "/") for s in files}
        # node_modules ignored
        self.assertFalse(any("node_modules" in p for p in paths))
        # category + abspath populated
        self.assertTrue(all(s["category"] == "Personal" for s in files))
        self.assertTrue(all(s["abspath"] for s in files))
        # sensitive .env present but content withheld
        env = next(s for s in files if s["path"].endswith(".env"))
        self.assertIn("withheld", env["snippet"])
        # text file snippet captured
        sql = next(s for s in files if s["path"].endswith("data.sql"))
        self.assertIn("assets", sql["snippet"])

    def test_depth_two_splits(self):
        sigs = scan.scan([(str(self.tmp), "Personal")], depth=2)
        clusters = {s["cluster"] for s in sigs if s["kind"] == "file"}
        self.assertIn("ProjA/Reports", clusters)
        self.assertIn("ProjA/Scripts", clusters)


if __name__ == "__main__":
    unittest.main()
