"""Render reconstructed projects as a self-contained HTML timeline.

Grouped by category (Company / Freelance / Personal). Each project drills down
into workstreams -> sub-areas -> the actual files, which are clickable links that
open the original document (Excel/Word/etc.) in its native app.
"""

from __future__ import annotations

import html
import json
from pathlib import Path
from urllib.parse import quote

CATEGORY_ORDER = ["Company", "Freelance", "Personal"]

_CSS = """
:root { --ink:#1a1a1a; --muted:#6b7280; --line:#e5e7eb; --bg:#fafafa; }
* { box-sizing: border-box; }
body { font: 15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif; color:var(--ink);
       background:var(--bg); margin:0; padding:48px 24px; }
.wrap { max-width: 820px; margin: 0 auto; }
h1 { font-size: 22px; font-weight: 650; margin: 0 0 4px; }
.sub { color: var(--muted); margin: 0 0 32px; font-size: 13px; }
.cat { font-size: 12px; font-weight: 650; letter-spacing: .08em; text-transform: uppercase;
       color:#9ca3af; margin: 28px 0 14px; border-bottom: 1px solid var(--line); padding-bottom:6px; }
.item { position: relative; padding: 0 0 28px 24px; border-left: 2px solid var(--line); }
.item::before { content:""; position:absolute; left:-7px; top:4px; width:12px;
   height:12px; border-radius:50%; background:#fff; border:2px solid #9ca3af; }
.date { color: var(--muted); font-size: 12px; letter-spacing:.02em; }
.name { font-weight: 600; font-size: 16px; margin: 2px 0 4px; }
.desc { color:#374151; margin: 0 0 8px; }
.skills span { display:inline-block; background:#fff; border:1px solid var(--line);
   border-radius:6px; padding:1px 8px; font-size:12px; margin:0 6px 6px 0; color:#374151; }
.meta { color: var(--muted); font-size: 12px; }
.conf { font-variant-numeric: tabular-nums; }
.low { color:#b45309; }
details.bd { margin: 8px 0 0; }
details.bd > summary { cursor: pointer; font-size: 13px; color:#374151; font-weight:550; }
.ws { margin: 6px 0 0 14px; }
.ws > summary { cursor: pointer; font-size: 13px; }
.ws .cnt { color: var(--muted); font-variant-numeric: tabular-nums; }
.tasks { margin: 4px 0 8px 22px; padding: 0; list-style: none; font-size: 12.5px; }
.tasks li { padding: 1px 0; }
.tasks a { color:#2563eb; text-decoration: none; }
.tasks a:hover { text-decoration: underline; }
.hint { color: var(--muted); font-size: 11px; margin: 2px 0 0 22px; }
.ctrls { margin-top: 8px; display: flex; gap: 8px; align-items: center; }
.ctrls button, .ctrls select { font-size: 12px; padding: 2px 8px; border: 1px solid var(--line);
   border-radius: 6px; background:#fff; cursor: pointer; color:#374151; }
.ctrls button:hover { background:#f3f4f6; }
[contenteditable]:focus { outline: 2px solid #c7d2fe; border-radius: 4px; }
.badge { font-size: 11px; color:#059669; border:1px solid #a7f3d0; background:#ecfdf5;
   border-radius: 6px; padding: 0 6px; margin-left: 6px; }
.hidden-sec { margin-top: 32px; opacity: .75; }
.hidden-sec summary { cursor:pointer; color:var(--muted); font-size:13px; }
.toolbar { display:flex; gap:12px; align-items:center; margin: 0 0 8px; flex-wrap:wrap; }
#search { flex:1; min-width:200px; padding:7px 10px; border:1px solid var(--line);
   border-radius:8px; font-size:14px; }
.addbox > summary { cursor:pointer; font-size:13px; color:#2563eb; }
.addform { display:flex; gap:8px; margin-top:8px; flex-wrap:wrap; align-items:center; }
.addform input, .addform select { padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:13px; }
.addform #np-name { min-width:180px; } .addform #np-desc { min-width:220px; flex:1; }
.addform button { padding:6px 12px; border:1px solid #2563eb; background:#2563eb; color:#fff;
   border-radius:6px; cursor:pointer; font-size:13px; }
.rm { border-color:#fca5a5 !important; color:#b91c1c !important; }
.mtag { font-size:11px; color:#2563eb; border:1px solid #bfdbfe; background:#eff6ff;
   border-radius:6px; padding:0 6px; margin-left:6px; }
"""

_CATEGORIES = ["Company", "Freelance", "Personal"]

_EDIT_JS = """
<script>
function curate(pid, patch){
  return fetch('/api/curate', {method:'POST',
    headers:{'content-type':'application/json'},
    body: JSON.stringify(Object.assign({pid:pid}, patch))})
    .then(r => { if(patch.status!==undefined || patch.category!==undefined) location.reload(); });
}
function save(el){ curate(el.dataset.pid, {[el.dataset.field]: el.innerText.trim()}); }
function setcat(sel){ curate(sel.dataset.pid, {category: sel.value}); }
function post(path, obj){ return fetch(path, {method:'POST',
  headers:{'content-type':'application/json'}, body: JSON.stringify(obj)}); }
function addProject(){
  const name=document.getElementById('np-name').value.trim();
  if(!name){ document.getElementById('np-name').focus(); return; }
  post('/api/add', {name, category: document.getElementById('np-cat').value,
    description: document.getElementById('np-desc').value.trim()}).then(()=>location.reload());
}
function removeProject(pid){
  if(confirm('Remove this manually-added project?'))
    post('/api/remove', {pid}).then(()=>location.reload());
}
function filterProjects(q){
  q=q.toLowerCase();
  document.querySelectorAll('.item').forEach(el=>{
    el.style.display = (el.dataset.search||'').includes(q) ? '' : 'none';
  });
}
</script>
"""


def _file_url(abspath: str) -> str:
    return "file:///" + quote(abspath.replace("\\", "/"), safe="/:")


def _files_html(files: list[dict]) -> str:
    if not files:
        return ""
    lis = []
    for fe in files:
        nm = html.escape(fe.get("name", ""))
        ap = fe.get("abspath", "")
        if ap:
            lis.append(f'<li><a href="{_file_url(ap)}" title="{html.escape(ap)}">{nm}</a></li>')
        else:
            lis.append(f"<li>{nm}</li>")
    return f"<ul class='tasks'>{''.join(lis)}</ul>"


def _dates(node: dict) -> str:
    s, e = node.get("date_start"), node.get("date_end")
    parts = [x for x in (s, e) if x]
    return " – ".join(dict.fromkeys(parts)) if parts else ""


def _breakdown_html(breakdown: list[dict]) -> str:
    if not breakdown:
        return ""
    ws_rows = []
    for w in breakdown:
        name = html.escape(w["name"])
        inner = ""
        for c in w.get("children", []):
            cd = _dates(c)
            inner += (
                f"<details class='ws'><summary>{html.escape(c['name'])} "
                f"<span class='cnt'>· {c['count']} files{(' · ' + cd) if cd else ''}</span>"
                f"</summary>{_files_html(c.get('files', []))}</details>")
        inner += _files_html(w.get("files", []))
        wd = _dates(w)
        ws_rows.append(
            f"<details class='ws'><summary>{name} "
            f"<span class='cnt'>· {w['count']} files{(' · ' + wd) if wd else ''}</span>"
            f"</summary>{inner}</details>")
    return (f"<details class='bd'><summary>{len(breakdown)} workstreams "
            f"(click to expand · file links open the original)</summary>"
            f"{''.join(ws_rows)}</details>")


def _conf_class(c: float) -> str:
    return "low" if c < 0.6 else ""


def _project_html(p: dict, interactive: bool = False) -> str:
    skills = "".join(f"<span>{html.escape(s)}</span>" for s in p.get("skills", []))
    ev = p.get("evidence", {})
    conf = float(p.get("confidence") or 0)
    date = " – ".join(x for x in [p.get("date_start"), p.get("date_end")] if x)
    versions = p.get("versions", [])
    vtag = (f" <span class='cnt' style='color:#9333ea'>· {len(versions)} versions merged</span>"
            if versions else "")
    pid = html.escape(p.get("pid", ""))
    confirmed = p.get("status") == "confirmed"
    badge = "<span class='badge'>✓ confirmed</span>" if confirmed else ""
    is_manual = bool(p.get("manual"))
    mtag = "<span class='mtag'>added by you</span>" if is_manual else ""
    ws_names = " ".join(w.get("name", "") for w in p.get("breakdown", []))
    search = html.escape(" ".join([
        p.get("name", ""), p.get("description", ""), p.get("category", ""),
        " ".join(p.get("skills", [])), ws_names]).lower())

    if interactive:
        name = (f"<span class='name' contenteditable data-pid=\"{pid}\" "
                f"data-field='name' onblur='save(this)'>"
                f"{html.escape(p.get('name', 'Untitled'))}</span>{vtag}{badge}{mtag}")
        desc = (f"<div class='desc' contenteditable data-pid=\"{pid}\" "
                f"data-field='description' onblur='save(this)'>"
                f"{html.escape(p.get('description', ''))}</div>")
        opts = "".join(
            f"<option {'selected' if p.get('category') == c else ''}>{c}</option>"
            for c in _CATEGORIES)
        remove_btn = (f"<button class='rm' onclick=\"removeProject('{pid}')\">Remove</button>"
                      if is_manual else "")
        ctrls = f"""
      <div class="ctrls">
        <button onclick="curate('{pid}',{{status:'confirmed'}})">✓ Confirm</button>
        <button onclick="curate('{pid}',{{status:'hidden'}})">Hide</button>
        <select data-pid="{pid}" onchange="setcat(this)">{opts}</select>
        {remove_btn}
      </div>"""
    else:
        name = f"{html.escape(p.get('name', 'Untitled'))}{vtag}{badge}{mtag}"
        desc = f"<div class='desc'>{html.escape(p.get('description', ''))}</div>"
        ctrls = ""

    return f"""
    <div class="item" data-search="{search}">
      <div class="date">{html.escape(date or 'undated')}</div>
      <div class="name">{name}</div>
      {desc}
      <div class="skills">{skills}</div>
      <div class="meta">
        {ev.get('files', 0)} files · {ev.get('commits', 0)} commits ·
        confidence <span class="conf {_conf_class(conf)}">{conf:.0%}</span> ·
        {html.escape(p.get('method', ''))}
      </div>
      {_breakdown_html(p.get('breakdown', []))}
      {ctrls}
    </div>"""


def render(projects: list[dict], title: str = "Vitae — Reconstructed Career",
           interactive: bool = False, hidden: list[dict] | None = None) -> str:
    by_cat: dict[str, list[dict]] = {}
    for p in projects:
        by_cat.setdefault(p.get("category", "Company"), []).append(p)
    ordered = [c for c in CATEGORY_ORDER if c in by_cat]
    ordered += [c for c in sorted(by_cat) if c not in CATEGORY_ORDER]

    sections = []
    for cat in ordered:
        items = sorted(by_cat[cat], key=lambda p: p.get("date_start") or "", reverse=True)
        sections.append(f"<div class='cat'>{html.escape(cat)}</div>"
                        + "\n".join(_project_html(p, interactive) for p in items))
    body = "\n".join(sections) or "<p class='sub'>No projects reconstructed.</p>"

    hidden_html = ""
    if interactive and hidden:
        hrows = "\n".join(_project_html(p, interactive) for p in hidden)
        hidden_html = (f"<details class='hidden-sec'><summary>{len(hidden)} hidden "
                       f"project(s) — click to review / restore</summary>{hrows}</details>")

    edit_note = ("Click a name or description to edit. Confirm the good ones, "
                 "hide noise — changes save automatically."
                 if interactive else
                 "Expand a project to see workstreams, tasks, and original files.")
    js = _EDIT_JS if interactive else ""
    toolbar = ""
    if interactive:
        catopts = "".join(f"<option>{c}</option>" for c in _CATEGORIES)
        toolbar = f"""
<div class="toolbar">
  <input id="search" placeholder="Search projects, skills, workstreams…"
         oninput="filterProjects(this.value)">
  <details class="addbox"><summary>+ Add project (freelance / personal)</summary>
    <div class="addform">
      <input id="np-name" placeholder="Project name">
      <select id="np-cat">{catopts}</select>
      <input id="np-desc" placeholder="Short description (optional)">
      <button onclick="addProject()">Add</button>
    </div>
  </details>
</div>"""
    return f"""<!doctype html><html><head><meta charset="utf-8">
<title>{html.escape(title)}</title><style>{_CSS}</style></head>
<body><div class="wrap">
<h1>{html.escape(title)}</h1>
<p class="sub">{len(projects)} projects across {len(ordered)} categories,
reconstructed from local files + git. {edit_note}</p>
{toolbar}
{body}
{hidden_html}
</div>{js}</body></html>"""


def write_html(projects: list[dict], out_path: str) -> None:
    Path(out_path).write_text(render(projects), encoding="utf-8")
    print(f"  wrote timeline -> {out_path}")


def load(path: str) -> list[dict]:
    return json.loads(Path(path).read_text(encoding="utf-8"))
