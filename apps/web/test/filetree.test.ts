import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildFileTree,
  fileMatchesSkill,
  countFiles,
  collectSignalIds,
  deriveSkillsFromPaths,
  collectFolderPaths,
  fileCategory,
  groupFiles,
  recommendGrouping,
  planReorg,
  type ProjectFile,
} from "../lib/filetree";

const f = (signalId: string, path: string): ProjectFile => ({ signalId, path, name: path.split(/[\\/]/).pop()! });
const ff = (signalId: string, path: string, capturedAt?: string): ProjectFile => ({
  signalId,
  path,
  name: path.split(/[\\/]/).pop()!,
  capturedAt: capturedAt ?? null,
});

test("buildFileTree collapses the shared root and nests by folder", () => {
  const { roots, rootLabel } = buildFileTree([
    f("a", "D:\\Catalyst-DCT\\dct\\services\\agents\\a.py"),
    f("b", "D:\\Catalyst-DCT\\dct\\services\\agents\\b.py"),
    f("c", "D:\\Catalyst-DCT\\dct\\templates\\c.html"),
  ]);
  assert.equal(rootLabel, "D:\\Catalyst-DCT\\dct", "shared parent folders collapsed into the root label");
  assert.deepEqual(roots.map((n) => n.name), ["services", "templates"]);
  assert.equal(roots[0].isFile, false);
  const agents = roots[0].children[0];
  assert.equal(agents.name, "agents");
  assert.deepEqual(agents.children.map((n) => n.name), ["a.py", "b.py"]);
  assert.equal(agents.children[0].isFile, true);
  assert.equal(agents.children[0].signalId, "a");
});

test("buildFileTree handles a single file and POSIX paths", () => {
  const { roots, rootLabel } = buildFileTree([f("x", "/home/u/work/report.pdf")]);
  assert.equal(rootLabel, "/home/u/work");
  assert.deepEqual(roots.map((n) => n.name), ["report.pdf"]);
  assert.equal(roots[0].isFile, true);
});

test("buildFileTree empty input", () => {
  const { roots, rootLabel } = buildFileTree([]);
  assert.equal(roots.length, 0);
  assert.equal(rootLabel, "");
});

test("countFiles counts only leaves", () => {
  const { roots } = buildFileTree([
    f("a", "D:\\p\\x\\a.py"),
    f("b", "D:\\p\\x\\b.py"),
    f("c", "D:\\p\\y\\c.sql"),
  ]);
  assert.equal(countFiles(roots), 3);
});

test("fileMatchesSkill: extension match for language skills", () => {
  assert.equal(fileMatchesSkill("D:\\p\\proc.sql", "PL/SQL"), true);
  assert.equal(fileMatchesSkill("D:\\p\\app.py", "Python"), true);
  assert.equal(fileMatchesSkill("D:\\p\\App.tsx", "React"), true);
  assert.equal(fileMatchesSkill("D:\\p\\app.py", "PL/SQL"), false);
});

test("fileMatchesSkill: path-keyword match for topical skills", () => {
  assert.equal(fileMatchesSkill("D:\\Catalyst\\EAM-Migration\\plan.docx", "Oracle EAM"), true);
  assert.equal(fileMatchesSkill("D:\\Catalyst\\Training\\guide.docx", "Training"), true);
  assert.equal(fileMatchesSkill("D:\\Catalyst\\Billing\\x.docx", "Training"), false);
});

test("fileMatchesSkill: empty skill matches everything", () => {
  assert.equal(fileMatchesSkill("D:\\p\\anything.zzz", ""), true);
});

test("collectSignalIds gathers all file ids under nodes", () => {
  const { roots } = buildFileTree([
    f("a", "D:\\p\\x\\a.py"),
    f("b", "D:\\p\\x\\b.py"),
    f("c", "D:\\p\\y\\c.sql"),
  ]);
  assert.deepEqual(collectSignalIds(roots).sort(), ["a", "b", "c"]);
  const x = roots.find((n) => n.name === "x")!;
  assert.deepEqual(collectSignalIds(x.children).sort(), ["a", "b"]);
});

test("collectFolderPaths lists every folder", () => {
  const { roots } = buildFileTree([f("a", "D:\\p\\x\\deep\\a.py"), f("c", "D:\\p\\y\\c.sql")]);
  const folders = collectFolderPaths(roots);
  assert.ok(folders.some((p) => p.endsWith("x")));
  assert.ok(folders.some((p) => p.endsWith("deep")));
  assert.ok(folders.some((p) => p.endsWith("y")));
});

test("deriveSkillsFromPaths maps extensions, ranks by frequency", () => {
  const skills = deriveSkillsFromPaths(["a.py", "b.py", "c.sql", "d.tsx", "e.unknownext"]);
  assert.ok(skills.includes("Python"));
  assert.ok(skills.includes("PL/SQL"));
  assert.ok(skills.includes("React"));
  assert.equal(skills[0], "Python", "most frequent first");
});

test("fileCategory buckets by extension", () => {
  assert.equal(fileCategory("a.docx"), "Documents");
  assert.equal(fileCategory("a.xlsx"), "Spreadsheets");
  assert.equal(fileCategory("a.pdf"), "PDFs");
  assert.equal(fileCategory("a.sql"), "Code");
  assert.equal(fileCategory("a.zzz"), "Other");
});

test("groupFiles 'type' groups by category, misc bucket last", () => {
  const { roots, rootLabel } = groupFiles(
    [ff("a", "D:\\p\\x.docx"), ff("b", "D:\\p\\y.sql"), ff("c", "D:\\p\\z.zzz")],
    "type", [], "name",
  );
  assert.equal(rootLabel, "");
  assert.deepEqual(roots.map((n) => n.name), ["Code", "Documents", "Other"]);
  assert.equal(roots[0].isFile, false);
});

test("groupFiles 'date' nests months under years (newest first), Undated last", () => {
  const { roots } = groupFiles(
    [ff("a", "D:\\p\\a.txt", "2024-03-01T00:00:00Z"), ff("b", "D:\\p\\b.txt", "2019-01-01T00:00:00Z"), ff("c", "D:\\p\\c.txt")],
    "date", [], "name",
  );
  assert.deepEqual(roots.map((n) => n.name), ["2024", "2019", "Undated"]);
  // 2024 → month folder → file
  assert.equal(roots[0].children[0].name, "03 March");
  assert.equal(roots[0].children[0].isFile, false);
  assert.equal(roots[0].children[0].children[0].isFile, true);
  assert.equal(roots[1].children[0].name, "01 January");
  // Undated holds files directly (no month level)
  assert.equal(roots[2].children[0].isFile, true);
});

test("planReorg 'type' moves files into category folders, collision-safe", () => {
  const root = "D:\\proj";
  const plan = planReorg(
    [ff("a", "D:\\proj\\sub\\report.docx"), ff("b", "D:\\proj\\other\\report.docx"), ff("c", "D:\\proj\\notes.sql")],
    "type", [], root,
  );
  const tos = plan.map((p) => p.to);
  assert.ok(tos.includes("D:\\proj\\Documents\\report.docx"));
  assert.ok(tos.includes("D:\\proj\\Documents\\report (2).docx"), "collision suffixed, never overwrites");
  assert.ok(tos.includes("D:\\proj\\Code\\notes.sql"));
});

test("planReorg skips files already in place", () => {
  assert.deepEqual(planReorg([ff("a", "D:\\proj\\Documents\\x.docx")], "type", [], "D:\\proj"), []);
});

test("planReorg 'skill' uses first matching skill, sanitized folder", () => {
  const plan = planReorg([ff("a", "D:\\proj\\proc.sql")], "skill", ["PL/SQL"], "D:\\proj");
  assert.equal(plan[0].to, "D:\\proj\\PL-SQL\\proc.sql");
});

test("planReorg 'date' nests year/month, 'disk' is a no-op", () => {
  const plan = planReorg([ff("a", "D:\\proj\\x.txt", "2024-03-01T00:00:00Z")], "date", [], "D:\\proj");
  assert.equal(plan[0].to, "D:\\proj\\2024\\03 March\\x.txt");
  assert.deepEqual(planReorg([ff("a", "D:\\proj\\x.txt")], "disk", [], "D:\\proj"), []);
});

test("groupFiles 'skill' groups by skill with Unmatched bucket", () => {
  const { roots } = groupFiles(
    [ff("a", "D:\\p\\proc.sql"), ff("b", "D:\\p\\readme.md")],
    "skill", ["PL/SQL"], "name",
  );
  const plsql = roots.find((n) => n.name === "PL/SQL");
  assert.ok(plsql && plsql.children.length === 1);
  assert.ok(roots.some((n) => n.name === "Unmatched"));
});

test("groupFiles 'disk' delegates to the on-disk tree", () => {
  const { rootLabel } = groupFiles([ff("a", "D:\\p\\sub\\a.txt")], "disk", [], "name");
  assert.ok(rootLabel.length > 0, "disk view keeps the shared root label");
});

test("recommendGrouping: office-heavy → type, code-heavy → disk", () => {
  assert.equal(recommendGrouping([ff("a", "a.docx"), ff("b", "b.xlsx"), ff("c", "c.pdf")]), "type");
  assert.equal(recommendGrouping([ff("a", "a.py"), ff("b", "b.ts"), ff("c", "c.sql")]), "disk");
  assert.equal(recommendGrouping([]), "disk");
});
