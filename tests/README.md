# HDS 1.2.0 — local checks for hc_weather

`python3 tests/hds_smoke.py` runs **local preflight only** (structure, PHP/JS/shell syntax, catalog keys/placeholders and narrow secret scan). It is **not** Publisher CP21 evidence of isolated Nextcloud installation, application permission enforcement, performance, data migration, or full security audit.


The preflight requires `php`, `node`, `python3`, and `sh`. Any missing binary causes the corresponding test to fail, rather than being falsely marked PASS.

Current release evidence is generated independently by the Publisher.

`node tests/synoptic-field.cjs` checks isotherms, isobars, missing values, the map seam, wind direction and terrain masking.
