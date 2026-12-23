# Season 2 acceptance matrix — evidence-based, 2026-12-23

**None of the 41 items is certified complete.** Partial work is not equivalent to a working, tested feature on the production stack. All statuses below are explicitly provisional.

| ID | Status | Evidence / outstanding work |
|---|---|---|
| S01 | Partial | Pure lifecycle validator + synthetic preview; no server persistence |
| S02 | Partial | 5/6 team browser tests; full account/market integration pending |
| S03 | Partial | Roster/captain uniqueness validation only |
| S04 | Partial | Season-scoped projections; full server filtering pending |
| S05 | Partial | Approved-only honors projection; archive persistence pending |
| S06 | Partial | Initial numeric validation; transactional ledger pending |
| S07 | Partial | Synthetic preview only; current season pointer pending |
| M01 | Partial | Scheduler + PG QA; production guard pending |
| M02 | Not certified | Requires implementation, role/API tests, and review |
| M03 | Not certified | Requires implementation, role/API tests, and review |
| M04 | Not certified | Requires implementation, role/API tests, and review |
| M05 | Not certified | Requires implementation, role/API tests, and review |
| M06 | Partial | Official fixture projection and revision dedupe; DB transactional result pending |
| M07 | Partial | Referee workflow model and tests; server authorization pending |
| M08 | Partial | Knockout first-round and winner model; complete bracket pending |
| A01 | Not certified | Requires implementation, role/API tests, and review |
| A02 | Not certified | Requires implementation, role/API tests, and review |
| A03 | Not certified | Requires implementation, role/API tests, and review |
| A04 | Not certified | Requires implementation, role/API tests, and review |
| A05 | Partial | Effective contract status model; real server integration pending |
| A06 | Not certified | Requires implementation, role/API tests, and review |
| A07 | Partial | Deduplicated alert model; delivery pending |
| A08 | Not certified | Requires implementation, role/API tests, and review |
| T01 | Not certified | Requires implementation, role/API tests, and review |
| T02 | Partial | Team comparison projection only |
| T03 | Partial | Five-result form projection |
| T04 | Not certified | Requires implementation, role/API tests, and review |
| T05 | Not certified | Requires implementation, role/API tests, and review |
| T06 | Not certified | Requires implementation, role/API tests, and review |
| U01 | Not certified | Requires implementation, role/API tests, and review |
| U02 | Partial | News deduplication model; existing live news integration pending |
| U03 | Partial | Audience-filtered notification model; delivery pending |
| U04 | Not certified | Requires implementation, role/API tests, and review |
| U05 | Not certified | Requires implementation, role/API tests, and review |
| U06 | Not certified | Requires implementation, role/API tests, and review |
| P01 | Not certified | Requires implementation, role/API tests, and review |
| P02 | Partial | Optimistic concurrency helper; atomic server compare-and-swap pending |
| P03 | Partial | Read-only security inventory; functional role tests pending |
| P04 | Not certified | Requires implementation, role/API tests, and review |
| P05 | Not certified | Requires implementation, role/API tests, and review |
| P06 | Partial | Synthetic browser 5/6 team preview; full end-to-end pending |

## Release blockers

- Independent backup restore P05 has not been demonstrated.
- Four distinct real-role tests and two-manager concurrency P01/P02 are not complete.
- Production database schema and RPC security have not been independently authorized/validated.
- The manager's live browser review has not occurred; Browser tool currently reports missing originating browser context.
- Synthetic preview is not a production-connected environment and is not published to main.
- No official team list, captain assignment, contract carryover rules, scoring policy or start date has been approved.
- No season activation or production deployment is authorized by this matrix.
