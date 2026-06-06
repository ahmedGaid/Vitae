"""Upload derived signals to the Vitae web API (POST /api/signals).

Stdlib urllib only. Sends the device key as a Bearer token, batches uploads, and
retries on 429/5xx with backoff (same hardening the spike's LLM client learned).
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request

USER_AGENT = "vitae-agent/0.1"


def _post_batch(api_base: str, key: str, batch: list[dict],
                retries: int = 4, timeout: int = 60) -> dict:
    url = api_base.rstrip("/") + "/api/signals"
    data = json.dumps({"signals": batch}).encode("utf-8")
    headers = {
        "content-type": "application/json",
        "authorization": f"Bearer {key}",
        "user-agent": USER_AGENT,
    }
    delay = 1.0
    last_err = ""
    for attempt in range(retries):
        req = urllib.request.Request(url, data=data, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "ignore")
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                retry_after = e.headers.get("Retry-After")
                wait = float(retry_after) if retry_after and retry_after.isdigit() else delay
                time.sleep(wait)
                delay *= 2
                continue
            # 401/413/422 etc. are not retryable — surface them.
            raise RuntimeError(f"upload failed ({e.code}): {body}") from e
        except urllib.error.URLError as e:
            last_err = str(e.reason)
            if attempt < retries - 1:
                time.sleep(delay)
                delay *= 2
                continue
            raise RuntimeError(f"cannot reach {url}: {last_err}") from e
    raise RuntimeError(f"upload failed after {retries} attempts: {last_err}")


def upload(api_base: str, key: str, signals: list[dict],
           batch_size: int = 200) -> dict:
    """Upload all signals in batches. Returns aggregate {inserted, skipped}."""
    inserted = skipped = 0
    for i in range(0, len(signals), batch_size):
        batch = signals[i:i + batch_size]
        res = _post_batch(api_base, key, batch)
        inserted += int(res.get("inserted", 0))
        skipped += int(res.get("skipped", 0))
        print(f"  batch {i // batch_size + 1}: +{res.get('inserted', 0)} "
              f"({res.get('skipped', 0)} already uploaded)")
    return {"inserted": inserted, "skipped": skipped}
