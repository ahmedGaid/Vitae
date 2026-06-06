import unittest

from spike_a import reconstruct as rec


def fsig(repo, cluster, path, cat="Company", when="2024-01-01T00:00:00+00:00"):
    return {"kind": "file", "repo": repo, "cluster": cluster, "category": cat,
            "when": when, "path": path, "abspath": "C:/" + path,
            "ext": path[path.rfind("."):], "snippet": "", "commit_hash": "",
            "folders": []}


class TestNormAndDetect(unittest.TestCase):
    def test_norm_name(self):
        self.assertEqual(rec._norm_name("dukkani_v2 (2)"), "dukkani")
        self.assertEqual(rec._norm_name("DUKKANI"), "dukkani")
        self.assertEqual(rec._norm_name("marketpro_full (3)"), "marketpro_full")
        self.assertEqual(rec._norm_name("App-final"), "app")

    def test_detect_merge_groups(self):
        clusters = [
            {"name": "dukkani_v2", "category": "Personal", "files": [], "commits": []},
            {"name": "DUKKANI", "category": "Personal", "files": [], "commits": []},
            {"name": "Speedread", "category": "Personal", "files": [], "commits": []},
        ]
        groups = rec.detect_merge_groups(clusters)
        self.assertEqual(len(groups), 1)
        _, (cat, base), members = groups[0]
        self.assertEqual((cat, base), ("Personal", "dukkani"))
        self.assertEqual(len(members), 2)


class TestCluster(unittest.TestCase):
    def test_groups_and_drops_singletons(self):
        sigs = [
            fsig("repo", "ProjA", "ProjA/a.py"),
            fsig("repo", "ProjA", "ProjA/b.py"),
            fsig("repo", "Lonely", "Lonely/x.py"),   # singleton -> dropped
        ]
        clusters = rec.cluster(sigs)
        names = {c["name"] for c in clusters}
        self.assertIn("ProjA", names)
        self.assertNotIn("Lonely", names)
        self.assertEqual(clusters[0]["category"], "Company")


class TestMerge(unittest.TestCase):
    def _clusters(self):
        return rec.cluster([
            fsig("r", "dukkani_v2", "dukkani_v2/a.py", "Personal"),
            fsig("r", "dukkani_v2", "dukkani_v2/b.py", "Personal"),
            fsig("r", "DUKKANI", "DUKKANI/a.py", "Personal"),
            fsig("r", "DUKKANI", "DUKKANI/b.py", "Personal"),
            fsig("r", "Speedread", "Speedread/x.py", "Personal"),
            fsig("r", "Speedread", "Speedread/y.py", "Personal"),
        ])

    def test_merge_all(self):
        merged = rec.merge_version_clusters(self._clusters())
        dukkani = [c for c in merged if c.get("versions")]
        self.assertEqual(len(dukkani), 1)
        self.assertEqual(set(dukkani[0]["versions"]), {"dukkani_v2", "DUKKANI"})

    def test_merge_approved_subset(self):
        clusters = self._clusters()
        merged = rec.merge_version_clusters(clusters, approved=set())  # approve none
        self.assertTrue(all(not c.get("versions") for c in merged))
        self.assertEqual(len(merged), 3)


class TestBreakdown(unittest.TestCase):
    def test_workstreams_and_files(self):
        cl = {"name": "ProjA", "files": [
            {"path": "ProjA/Reports/x.md", "abspath": "C:/ProjA/Reports/x.md", "when": "2024-03-01"},
            {"path": "ProjA/Reports/y.md", "abspath": "C:/ProjA/Reports/y.md", "when": "2024-05-01"},
            {"path": "ProjA/Scripts/z.py", "abspath": "C:/ProjA/Scripts/z.py", "when": "2024-04-01"},
        ]}
        bd = rec.build_breakdown(cl)
        names = {w["name"]: w for w in bd}
        self.assertIn("Reports", names)
        self.assertIn("Scripts", names)
        self.assertEqual(names["Reports"]["count"], 2)
        self.assertEqual(names["Reports"]["date_start"], "2024-03-01")
        self.assertEqual(names["Reports"]["date_end"], "2024-05-01")
        self.assertTrue(names["Reports"]["files"][0]["abspath"])

    def test_merged_prefix_strip_keeps_version_as_workstream(self):
        # merged project named "Dukkani" but files live under version folders
        cl = {"name": "Dukkani", "files": [
            {"path": "dukkani_v2/app.py", "abspath": "C:/dukkani_v2/app.py", "when": "2024-01-01"},
            {"path": "dukkani_v2/db.py", "abspath": "C:/dukkani_v2/db.py", "when": "2024-01-02"},
        ]}
        bd = rec.build_breakdown(cl)
        self.assertEqual(bd[0]["name"], "dukkani_v2")  # version is the workstream


if __name__ == "__main__":
    unittest.main()
