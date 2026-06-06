"""Local review server — the interactive curation loop.

Serves the timeline with editable project names/descriptions, confirm/hide
buttons, and a category picker. Every edit POSTs back and is saved to
curation.json immediately, so re-running the scan never loses your edits.
Stdlib http.server only; binds to localhost.

    GET  /            -> render projects + overrides (interactive)
    POST /api/curate  -> merge {pid, ...changes} into curation.json
"""

from __future__ import annotations

import json
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from . import curation
from . import render as rnd

_STATE: dict = {}  # projects, curation_path, overrides


class _Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # quiet
        pass

    def _send(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> dict:
        length = int(self.headers.get("Content-Length", 0))
        return json.loads(self.rfile.read(length) or b"{}")

    def do_GET(self) -> None:
        if self.path not in ("/", "/index.html"):
            self._send(404, b"not found", "text/plain")
            return
        state = _STATE["state"]
        projects = [dict(p) for p in _STATE["projects"]] + [dict(m) for m in state["manual"]]
        visible, hidden = curation.apply(projects, state)
        html = rnd.render(visible, interactive=True, hidden=hidden)
        self._send(200, html.encode("utf-8"), "text/html; charset=utf-8")

    def do_POST(self) -> None:
        state = _STATE["state"]
        try:
            data = self._body()
            if self.path == "/api/curate":
                curation.patch(state, data.pop("pid"), data)
            elif self.path == "/api/add":
                curation.add_manual(state, data)
            elif self.path == "/api/remove":
                curation.remove(state, data["pid"])
            else:
                self._send(404, b"not found", "text/plain")
                return
        except (ValueError, KeyError):
            self._send(400, b'{"ok":false}', "application/json")
            return
        curation.save(_STATE["curation_path"], state)
        self._send(200, b'{"ok":true}', "application/json")


def serve(projects_path: str, curation_path: str, port: int = 8765) -> None:
    _STATE["projects"] = json.loads(Path(projects_path).read_text(encoding="utf-8"))
    _STATE["curation_path"] = curation_path
    _STATE["state"] = curation.load(curation_path)

    httpd = HTTPServer(("127.0.0.1", port), _Handler)
    url = f"http://127.0.0.1:{port}/"
    print(f"  review server: {url}")
    print(f"  edits saved to: {curation_path}")
    print("  Ctrl+C to stop.")
    threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  stopped.")
        httpd.shutdown()
