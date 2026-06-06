"""HTTP client for the web app's internal worker endpoints (stdlib urllib).

Auth = the shared WORKER_SECRET in the x-worker-secret header.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request

USER_AGENT = "vitae-worker/0.1"


class WorkerClient:
    def __init__(self, api_base: str, secret: str, timeout: int = 60):
        self.api = api_base.rstrip("/")
        self.secret = secret
        self.timeout = timeout

    def _headers(self) -> dict:
        return {
            "content-type": "application/json",
            "x-worker-secret": self.secret,
            "user-agent": USER_AGENT,
        }

    def fetch_unprocessed(self, limit: int = 1000) -> list[dict]:
        url = f"{self.api}/api/internal/signals?limit={limit}"
        req = urllib.request.Request(url, headers=self._headers(), method="GET")
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return json.loads(resp.read().decode("utf-8")).get("signals", [])

    def post_suggestions(self, user_id: str, suggestions: list[dict],
                         processed_signal_ids: list[str]) -> dict:
        url = f"{self.api}/api/internal/suggestions"
        body = json.dumps({
            "userId": user_id,
            "suggestions": suggestions,
            "processedSignalIds": processed_signal_ids,
        }).encode("utf-8")
        req = urllib.request.Request(url, data=body, headers=self._headers(),
                                     method="POST")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "ignore")
            raise RuntimeError(f"suggestions post failed ({e.code}): {detail}") from e
