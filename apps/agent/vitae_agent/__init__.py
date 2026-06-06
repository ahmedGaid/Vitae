"""Vitae desktop agent (C2).

Scans configured folders + git repos into DERIVED signals (metadata + a capped,
secret-scrubbed snippet — never a raw file body) and uploads them to the Vitae
web API authenticated with a device key.

Stdlib-only, like the spike it was ported from.
"""

__version__ = "0.1.0"
