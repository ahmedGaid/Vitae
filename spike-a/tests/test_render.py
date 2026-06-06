import unittest

from spike_a import render as rnd


def proj(**kw):
    base = {"pid": "Company::mopco", "name": "MOPCO EAM", "description": "migration",
            "category": "Company", "skills": ["SQL"], "confidence": 0.8,
            "date_start": "2021-09-01", "date_end": "2024-01-01",
            "evidence": {"files": 10, "commits": 0}, "versions": [],
            "breakdown": [{"name": "Reports", "count": 2, "date_start": "2021",
                           "date_end": "2024", "files": [
                               {"name": "r 1.xlsx", "abspath": "D:/MOPCO/Reports/r 1.xlsx"}],
                           "children": []}]}
    base.update(kw)
    return base


class TestRender(unittest.TestCase):
    def test_file_url_encoding(self):
        url = rnd._file_url("D:\\MOPCO\\Reports\\r 1.xlsx")
        self.assertTrue(url.startswith("file:///D:/MOPCO/Reports/"))
        self.assertIn("%20", url)  # space encoded

    def test_static_render(self):
        html = rnd.render([proj()], interactive=False)
        self.assertIn("MOPCO EAM", html)
        self.assertIn("file:///D:/MOPCO/Reports/r%201.xlsx", html)
        # editable affordances + JS only exist in interactive mode
        self.assertNotIn("onblur='save(this)'", html)
        self.assertNotIn("addProject", html)

    def test_interactive_render(self):
        html = rnd.render([proj()], interactive=True,
                          hidden=[proj(pid="Company::old", name="Old")])
        self.assertIn('id="search"', html)
        self.assertIn("addProject", html)
        self.assertIn("data-field='name'", html)   # editable name attribute
        self.assertIn("data-search=", html)
        self.assertIn("hidden project", html)  # hidden section present

    def test_manual_project_has_remove(self):
        html = rnd.render([proj(pid="manual::gig", name="Gig", manual=True)],
                          interactive=True)
        self.assertIn("removeProject(", html)
        self.assertIn("added by you", html)

    def test_category_grouping_order(self):
        html = rnd.render([proj(category="Personal"), proj(category="Company")],
                          interactive=False)
        # Company section should appear before Personal (CATEGORY_ORDER)
        self.assertLess(html.index(">Company<"), html.index(">Personal<"))


if __name__ == "__main__":
    unittest.main()
