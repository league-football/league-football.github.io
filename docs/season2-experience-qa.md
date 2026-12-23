# Season 2 experience U01–U06 — candidate QA, 2026-12-23

Baseline: preview commit ddde40d2202dc42ef0e2d395670f306d37a76303; all work in a separate local clone. No production service, records, credentials, migration, push subscription, or deployment touched.

## Evidence and limits

- U01: Actual primary dashboard has season status, next eligible fixture, canonical pinned/latest news link, all verified active team rows, quick routes. When status is closed/ready/paused/unknown or identity does not match the live snapshot, current-only cards and legacy hard-coded trophy badges are hidden; historic routes preserved. Uses official season-core view and server clock; no school-status guess. Six browser scenarios pass with synthetic server. Integrated live status/fixture API and acceptance on real authenticated sessions remain open.
- U02: Reuses existing canonical news list, server-backed pin model, year/calendar normalization for latest article, local presentation dedup by stable ID across static/state/call DOMs; no article deletion. Historic call news remains in existing news page. Independently validate final combined production-schema news/pin permissions, timed calls, manager writes and reloads before certification. New generic dashboard links do not republish or copy private content.
- U03: Account-scoped preferences (public mode, current favorite, individual public read IDs, dedicated private in-site notifications and opt-in contract lead time). Uses active_uid and verified-role helper on server; response contains generic metadata only. Public legacy notice source and optional device opt-in maintained; private feed never delivered to device. User-specific private read/seen is idempotent and cross-session; public favorite acknowledgment only includes visible events; off leaves notices unread and does not create device subscriptions. JS + disposable PostgreSQL fixture + synthetic browser settings/ack verified. Final integrated production-schema authorization and true multi-device delivery/consent behavior still need testing; no device delivery was invoked in QA.
- U04: RTL styles scoped to new widgets, no unsafe horizontal overflow on synthetic browser at 320/390/768/1440 pixels; five/six team data six roles (guest, player, captain, referee, two managers). Actual iPhone Safari / Android Chrome / touch orientation and complete cross-role application routes remain pending. Chromium viewport simulation is not real phone/tablet testing.
- U05: In-memory single-in-flight status/notice polling, TTL, invalidation on auth, revision and offline, coalesced rendering, deferred module, no private browser data caching. Three-run local baseline/candidate measurements below: desktop slow network regressed and must be investigated in integrated build. No claim improved speed or satisfied release gate; changes add two small static assets.
- U06: New status from explicit server endpoint, no client inference; server timestamp displayed in Tehran Persian date when provided. Closed/ready/paused/unknown in synthetic manager session verified. Actual lifecycle manager mutation and two real sessions depend on season-core and final security gate.

## Executed

1. node tests/season2-experience.cjs — PASS 39 assertions.
2. node tests/season2-experience-pg.mjs — PASS 24 assertions using pinned disposable PGlite 0.3.14 and synthetic auth/season/contract/review tables (not production schema/auth proof).
3. python3 tests/build-league-preview.py; node tests/season2-experience-browser.cjs — PASS actual site entry point against isolated synthetic preview: public 5 teams @320, player 6 @390, captain 5 @768, manager 6 @1440, referee 6 @390, manager2 5 @1440. No missing assets, page errors or external requests. Manager checked closed/ready/paused/unknown display; signed users checked private settings, mark read, public off/all and mark all.
4. node tests/season2-notices.cjs — PASS 9 existing isolated projection assertions.
5. node tests/season2-experience-perf.cjs — baseline DCL vs candidate DCL median (three repetitions each, local isolated mock, same Chromium, simulated network 150ms latency/1.2Mbps down for slow run; not a field metric). Local test server disables cache deliberately: no real warm-cache or field latency claim.

| viewport | network | baseline DCL ms | candidate DCL ms |
|---|---|---:|---:|
| 390 | local | 423 | 447 |
| 390 | throttled | 5794 | 5930 |
| 1440 | local | 532 | 298 |
| 1440 | throttled | 6649 | 7409 |

Baseline 20 static resources / 610,026 transferred bytes; candidate 22 / 637,468. The throttled desktop difference (+760ms) fails to prove no noticeable regression. U05 remains partial pending final integrated measurements, optimization and regression tests.

Known additional limitations: mock data is entirely fabricated; no real authorized manager review, real school information, or release approval performed; no production migration run. These results do not certify any of the 41 items by themselves.

6. Existing sitewide-news-pins.cjs (local Chromium executable override only) — PASS four widths (320/390/768/1440), pin/unpin, two synthetic managers, public denial, cross-page feed, layout. All requests intercepted; no contact with production.
